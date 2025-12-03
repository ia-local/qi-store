// server.js

import 'dotenv/config'; // Pour charger les variables d'environnement (GEMINI_API_KEY, GROQ_API_KEY, STRIPE_API_KEY)
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import Groq from 'groq-sdk';
import Stripe from 'stripe'; 
// NOUVEAU: Importation de la fonction de hachage (Nécessite backend/utils/crypto_utils.js)
import { generateUniqueLicenseId } from './backend/utils/crypto_utils.js'; 
// Modules d'IA (Nécessite backend/image_generator.js et backend/video_generator.js)
import { generateImage } from './backend/image_generator.js';
import { generateVideo } from './backend/video_generator.js';

// Configuration de base
const app = express();
const port = 5011;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🚨 CORRECTION CRITIQUE : Déclaration UNIQUE des chemins de fichiers
const productsFilePath = path.join(__dirname, 'database.json');
const salesLogPath = path.join(__dirname, 'sales_log.json'); 

// Initialisation de Groq SDK
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

// Initialisation de Stripe (Assurez-vous d'avoir STRIPE_API_KEY dans .env)
const stripe = new Stripe(process.env.STRIPE_API_KEY);

// Middleware
// NOTE: express.json() est omis pour le Webhook, mais nécessaire pour les autres routes POST
app.use(cors()); // Autoriser les requêtes cross-origin
app.use(express.json()); // Pour parser le corps des requêtes JSON (pour toutes les routes SAUF /webhook)
app.use(express.static(path.join(__dirname, 'docs'))); // Servir les fichiers statiques (index.html, CSS, JS)
app.use('/assets', express.static(path.join(__dirname, 'assets'))); // Servir les images générées

// ----------------------------------------------------------------------
// A. Fonctions CRUD et Utilitaires
// ----------------------------------------------------------------------

/**
 * Lit les produits depuis database.json.
 * @returns {Array} Liste des produits.
 */
function readProducts() {
    try {
        const data = fs.readFileSync(productsFilePath, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        console.error("Erreur de lecture de database.json:", error.message);
        return [];
    }
}

/**
 * Écrit la liste des produits dans database.json.
 * @param {Array} products - Liste des produits.
 */
function writeProducts(products) {
    try {
        fs.writeFileSync(productsFilePath, JSON.stringify(products, null, 4), 'utf-8');
    } catch (error) {
        console.error("Erreur d'écriture de database.json:", error.message);
    }
}

/**
 * Ajoute un enregistrement de vente (ID unique) à sales_log.json.
 * @param {string} productId - L'ID du produit vendu.
 * @param {string} licenseId - L'ID de licence unique généré.
 * @param {string} customerEmail - L'email du client (si connu).
 */
function logSale(productId, licenseId, customerEmail = 'inconnu') {
    try {
        let salesLog = [];
        if (fs.existsSync(salesLogPath)) {
            const data = fs.readFileSync(salesLogPath, 'utf-8');
            salesLog = JSON.parse(data);
        }

        const saleRecord = {
            productId: productId,
            licenseId: licenseId,
            customerEmail: customerEmail,
            timestamp: new Date().toISOString()
        };

        salesLog.push(saleRecord);
        fs.writeFileSync(salesLogPath, JSON.stringify(salesLog, null, 4), 'utf-8');

    } catch (error) {
        console.error("Erreur d'écriture de sales_log.json:", error.message);
    }
}

/**
 * 🚨 NOUVELLE FONCTION (SIMULÉE) : Génère un certificat texte formaté.
 * @param {string} productName - Le nom du produit.
 * @param {string} licenseId - La clé de licence unique.
 * @returns {string} Le certificat complet.
 */
function generateValidationCertificate(productName, licenseId) {
    return `
======================================================
CERTIFICAT D'UNICITÉ - [Votre Nom] Editions
======================================================

FÉLICITATIONS !
Vous avez acquis l'édition numérique unique suivante :
Produit : ${productName}
Date d'Achat : ${new Date().toISOString()}

CLÉ DE LICENCE SÉCURISÉE (HASH CODE) :
${licenseId}

Instructions :
Cette clé est votre preuve unique de propriété. Conservez-la précieusement.
Un email contenant cette clé a également été envoyé pour votre archive.

======================================================
Propriété Garantie par IA Locale & Smart Contract (Q1 2026)
======================================================
`;
}

// ----------------------------------------------------------------------
// B. API ROUTING (Produits, Dashboard)
// ----------------------------------------------------------------------

/**
 * @route GET /api/products
 * @description Retourne la liste des produits avec pagination.
 */
app.get('/api/products', (req, res) => {
    const products = readProducts();
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 4;
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;

    const results = {};
    results.totalProducts = products.length;
    results.totalPages = Math.ceil(products.length / limit);
    results.currentPage = page;
    results.products = products.slice(startIndex, endIndex);

    res.json(results);
});

/**
 * @route GET /api/dashboard
 * @description Retourne les métriques clés pour le dashboard.
 */
app.get('/api/dashboard', (req, res) => {
    const products = readProducts();
    const totalInitialStock = products.reduce((acc, p) => acc + p.stock_initial, 0);
    const totalCurrentStock = products.reduce((acc, p) => acc + p.stock_actuel, 0);
    const totalSold = totalInitialStock - totalCurrentStock;

    res.json({
        total_initial_stock: totalInitialStock,
        total_current_stock: totalCurrentStock,
        total_sold: totalSold,
        total_products_count: products.length,
        next_drop: "2025-12-15T10:00:00Z" // Date de simulation pour un prochain lancement
    });
});

/**
 * 🚨 ROUTE OBSOLÈTE POUR LE FLUX STRIPE :
 * Elle est conservée pour la compatibilité avec generateValidationCertificate()
 * et la démo IA, mais le flux principal d'achat passe par Stripe Checkout.
 */
app.post('/api/products/buy/:id', (req, res) => {
    // ... (Logique inchangée pour la démo sans Stripe, mais non utilisée par le front-end actuel) ...
    return res.status(501).json({ error: "Utilisez /api/create-checkout-session pour l'achat." });
});


// ----------------------------------------------------------------------
// C. API ROUTING (Génération de Contenu IA)
// ----------------------------------------------------------------------

/**
 * @route POST /api/generate/analyze
 * @description Analyse un concept utilisateur via Groq.
 */
app.post('/api/generate/analyze', async (req, res) => {
    // ... (Logique Groq inchangée) ...
    const { concept } = req.body;

    if (!concept) {
        return res.status(400).json({ error: "Le concept est requis." });
    }

    try {
        const chatCompletion = await groq.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: "Tu es un stratège de contenu. Analyse le concept fourni par l'utilisateur pour en extraire le potentiel 'WOW', l'angle de rareté et le CTA à 1€."
                },
                {
                    role: "user",
                    content: `Analyse ce concept pour la promotion : ${concept}`
                }
            ],
            model: "llama-3.1-8b-instant"
        });

        res.json({
            analysis: chatCompletion.choices[0]?.message?.content || "Analyse indisponible."
        });

    } catch (error) {
        console.error("Erreur Groq:", error.message);
        res.status(500).json({ error: "Erreur lors de l'analyse IA." });
    }
});

/**
 * @route POST /api/generate/image
 * @description Génère une image via le module image_generator.js (Gemini).
 */
app.post('/api/generate/image', async (req, res) => {
    const { prompt } = req.body;

    if (!prompt) {
        return res.status(400).json({ error: "Le prompt de l'image est requis." });
    }

    try {
        const result = await generateImage(prompt);
        
        res.json({
            message: `Image générée et sauvegardée: ${result.fileName}`,
            fileName: result.fileName,
            base64: result.base64
        });

    } catch (error) {
        console.error("Erreur d'API Image:", error.message);
        res.status(500).json({ error: error.message || "Échec de la génération d'image." });
    }
});

/**
 * @route POST /api/generate/video
 * @description Lance la génération de vidéo via le module video_generator.js (Veo).
 */
app.post('/api/generate/video', async (req, res) => {
    const { prompt } = req.body;

    if (!prompt) {
        return res.status(400).json({ error: "Le prompt de la vidéo est requis." });
    }

    try {
        const result = await generateVideo(prompt);

        res.json({
            message: result.content,
            fileName: result.filename 
        });

    } catch (error) {
        console.error("Erreur d'API Vidéo:", error.message);
        res.status(500).json({ error: error.message || "Échec de la génération de vidéo." });
    }
});


// ----------------------------------------------------------------------
// D. API ROUTING (Paiement Stripe)
// ----------------------------------------------------------------------

/**
 * @route POST /api/create-checkout-session
 * @description Crée une session Stripe Checkout pour un produit donné.
 */
app.post('/api/create-checkout-session', async (req, res) => {
    const { productId } = req.body; // L'ID du produit à acheter

    if (!productId) {
        return res.status(400).json({ error: "L'ID du produit est requis." });
    }

    const products = readProducts();
    const product = products.find(p => p.id === productId);

    if (!product) {
        return res.status(404).json({ error: "Produit non trouvé." });
    }

    if (product.stock_actuel <= 0) {
        return res.status(400).json({ error: "Stock épuisé." });
    }
    
    const priceInCents = 100; // 1,00 €

    try {
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [
                {
                    price_data: {
                        currency: 'eur', 
                        product_data: {
                            name: product.nom,
                            description: product.description_courte,
                            images: [`${req.protocol}://${req.get('host')}/assets/${product.image_url}`],
                        },
                        unit_amount: priceInCents, 
                    },
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: `${req.protocol}://${req.get('host')}/docs/success.html?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${req.protocol}://${req.get('host')}/docs/index.html`,
            metadata: {
                product_id: productId,
            },
        });

        res.json({ id: session.id, url: session.url });

    } catch (error) {
        console.error("Erreur Stripe lors de la création de session:", error.message);
        res.status(500).json({ error: "Échec de la création de la session de paiement." });
    }
});

/**
 * @route GET /api/get-license/:sessionId
 * @description Récupère les détails de la session Stripe et la licence unique.
 * Utilisé par success.html.
 */
app.get('/api/get-license/:sessionId', async (req, res) => {
    const sessionId = req.params.sessionId;
    
    try {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        
        // Vérifier si le paiement a été complété et si la licence a été générée
        if (session.payment_status !== 'paid') {
            return res.status(400).json({ error: "Paiement non validé ou session expirée." });
        }
        
        const productId = session.metadata.product_id;
        
        // Chercher le Hash Code dans sales_log.json
        const salesLog = JSON.parse(fs.readFileSync(salesLogPath, 'utf-8'));
        const saleRecord = salesLog.find(sale => sale.productId === productId && sale.customerEmail === session.customer_details.email);
        
        if (!saleRecord) {
            return res.status(404).json({ error: "Licence introuvable. Contactez le support." });
        }
        
        const certificate = generateValidationCertificate(productId, saleRecord.licenseId);

        res.json({
            product_id: productId,
            license_id: saleRecord.licenseId,
            certificate: certificate
        });

    } catch (error) {
        console.error("Erreur de récupération de licence Stripe:", error.message);
        res.status(500).json({ error: "Erreur lors de la récupération de la licence." });
    }
});

/**
 * 🚨 NOUVELLE ROUTE : Envoi de l'email de licence (SIMULÉ)
 * @route POST /api/send-license-email
 */
app.post('/api/send-license-email', (req, res) => {
    const { email, licenseId, productName } = req.body;

    if (!email || !licenseId || !productName) {
        return res.status(400).json({ error: "Email, licence et nom du produit sont requis." });
    }

    // SIMULATION D'ENVOI D'EMAIL
    console.log(`\n======================================================`);
    console.log(`📧 EMAIL ENVOYÉ (SIMULATION):`);
    console.log(`   Destinataire: ${email}`);
    console.log(`   Objet: Votre Licence Unique pour ${productName}`);
    console.log(`   Hash Code: ${licenseId}`);
    console.log(`======================================================\n`);
    
    // En production, cette fonction utiliserait un module comme Nodemailer ou un service comme SendGrid.

    res.json({ success: true, message: "Email de licence simulé envoyé." });
});


// ----------------------------------------------------------------------
// E. Webhook Stripe (Logique Critique POST-PAIEMENT)
// ----------------------------------------------------------------------

/**
 * @route POST /webhook
 * @description Gère les événements POST-paiement de Stripe.
 */
app.post('/webhook', express.raw({type: 'application/json'}), async (req, res) => {
    let event;
    const signature = req.headers['stripe-signature'];
    
    // Logique de vérification du Webhook omise pour la démo (production REQUISE)
    try {
        event = req.body;
    } catch (err) {
        // En production, gérer l'erreur de signature
    }
    
    // Gérer l'événement `checkout.session.completed`
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const productId = session.metadata.product_id;
        const customerEmail = session.customer_details.email; // Récupération de l'email client
        
        console.log(`✅ Paiement réussi pour le produit: ${productId}. Déclenchement de la logique de stock et licence.`);

        try {
            let products = readProducts();
            const productIndex = products.findIndex(p => p.id === productId);

            if (productIndex !== -1 && products[productIndex].stock_actuel > 0) {
                let product = products[productIndex];

                // 1. Décrémentation du stock
                product.stock_actuel -= 1;

                // 2. Génération de l'ID de licence unique
                const uniqueLicenseId = generateUniqueLicenseId(productId);
                
                // 3. Mise à jour de database.json
                products[productIndex] = product;
                writeProducts(products);

                // 4. Enregistrement de la vente dans le log AVEC L'EMAIL
                logSale(productId, uniqueLicenseId, customerEmail);
                
                // 5. Envoi de l'email (Appel interne de la route simulée ou du module réel)
                await fetch(`http://localhost:${port}/api/send-license-email`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        email: customerEmail, 
                        licenseId: uniqueLicenseId, 
                        productName: product.nom 
                    })
                });
                
                console.log(`Stock décrémenté, licence ${uniqueLicenseId} générée, et email déclenché.`);
            } else {
                console.error(`Erreur Webhook: Stock pour ${productId} est déjà à zéro ou produit non trouvé.`);
            }

        } catch (error) {
            console.error("Erreur critique lors de la mise à jour post-Webhook:", error.message);
        }
    }

    // Répondre à Stripe pour accuser réception de l'événement
    res.json({ received: true });
});


// ----------------------------------------------------------------------
// F. Démarrage du Serveur
// ----------------------------------------------------------------------

app.listen(port, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Serveur Express démarré sur http://localhost:${port}`);
    console.log(`   Endpoint Stripe Checkout: /api/create-checkout-session`);
    console.log(`   Endpoint Webhook: /webhook`);
    console.log(`   Endpoint Licence Post-Paiement: /api/get-license/:sessionId`);
    console.log(`======================================================\n`);
});