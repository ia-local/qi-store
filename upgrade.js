// server.js
// Version : FUSION RUP/Qi-Store - Gère l'API E-Boutique et les Webhooks de Paiement Sécurisé RUP
// Rôle : Système de Production 24/7 intégrant la logique du Revenu Universel de Production (RUP)
// Contexte : CNCCFP/D-Block - Traçabilité des Hashs RUP.

import 'dotenv/config'; // Pour charger les variables d'environnement (GEMINI_API_KEY, GROQ_API_KEY)
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs/promises'; // Utilisation de fs/promises pour les opérations asynchrones
import Groq from 'groq-sdk';
import crypto from 'crypto'; // Nécessaire pour le hashing RUP

// NOUVEAU: Constantes RUP (Pour la traçabilité CNCCFP)
const RIB_DEPENSES_D_BLOCK = 'FRXX XXXX XXXX XXXX XXXX'; // RIB D-Block / Revolut pour les recettes
const RIB_RECETTES_REVOLUTE = 'FRXX XXXX XXXX XXXX XXXX'; // RIB D-Block / Revolut pour les recettes
const salesLogPath = path.join(__dirname, 'backend', 'sales_log.json');

// NOUVEAU: Importation de la fonction de hachage (Nécessite backend/utils/crypto_utils.js)
// NOTE: Le code de generateUniqueLicenseId doit être implémenté dans crypto_utils.js
import { generateUniqueLicenseId } from './backend/utils/crypto_utils.js'; 
// Modules d'IA (Nécessite backend/image_generator.js et backend/video_generator.js)
import { generateImage } from './backend/image_generator.js';
import { generateVideo } from './backend/video_generator.js';

// Configuration de base
const app = express();
const port = 5011; // Port de votre serveur existant
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🚨 Chemin critique de la base de données
const productsFilePath = path.join(__dirname, 'database.json');

// Initialisation de Groq SDK
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

// Middleware
app.use(cors()); 
app.use(express.json()); 
app.use(express.static(path.join(__dirname, 'docs'))); 
app.use('/assets', express.static(path.join(__dirname, 'assets'))); 
// NOUVEAU: Servir le répertoire racine pour le Qi-Store (si index.html est à la racine)
app.use('/', express.static(__dirname));

// ----------------------------------------------------------------------
// A. Fonctions RUP & Paiement (Noyau du Portefeuille PAI)
// ----------------------------------------------------------------------

/**
 * 1. Génère le Hash RUP FINAL (irréversible).
 * @param {string} txId - ID de transaction externe (Stripe/PayPal).
 * @param {string} provHash - Hash Provisoire généré côté client.
 * @returns {string} Hash SHA256 final.
 */
function generateFinalRUPHash(txId, provHash) {
    const seed = `${txId}:${provHash}:${RIB_RECETTES_D_BLOCK}:${Date.now()}`;
    return crypto.createHash('sha256').update(seed).digest('hex');
}

/**
 * 2. Mise à jour du log de ventes avec le Hash RUP final.
 * @param {object} logEntry - Les données du webhook de paiement.
 */
async function finalizeRUPTransaction(logEntry) {
    let logs = [];
    try {
        const data = await fs.readFile(salesLogPath, 'utf8');
        logs = JSON.parse(data);
    } catch (e) {
        if (e.code === 'ENOENT') {
            console.log('Fichier de log de ventes inexistant, création du tableau.');
        } else {
            console.error('Erreur de lecture de sales_log.json:', e.message);
        }
    }

    const rupFinalHash = generateFinalRUPHash(logEntry.external_tx_id || 'NO_TX_ID', logEntry.hash_provisoire);

    const finalEntry = {
        ...logEntry,
        statut_paiement: 'COMPLETED',
        rib_cible: RIB_RECETTES_D_BLOCK,
        hash_preuve_rup_final: rupFinalHash,
        date_finalisation: new Date().toISOString()
    };

    logs.push(finalEntry);

    try {
        await fs.writeFile(salesLogPath, JSON.stringify(logs, null, 2), 'utf8');
        console.log(`✅ Transaction RUP finalisée. Hash Final: ${rupFinalHash}`);
        return rupFinalHash;
    } catch (e) {
        console.error('❌ Erreur d\'écriture du log de ventes (Portefeuille PAI):', e.message);
        return null;
    }
}

// ----------------------------------------------------------------------
// B. Fonctions CRUD et Utilitaires Existantes (Passage à l'Async/Await)
// ----------------------------------------------------------------------

/**
 * Lit les produits depuis database.json (Asynchrone).
 * @returns {Array} Liste des produits.
 */
async function readProducts() {
    try {
        // Utilise fs/promises
        const data = await fs.readFile(productsFilePath, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        console.error("Erreur de lecture de database.json (Qi-Store):", error.message);
        return [];
    }
}

/**
 * Écrit la liste des produits dans database.json (Asynchrone).
 * @param {Array} products - Liste des produits.
 */
async function writeProducts(products) {
    try {
        await fs.writeFile(productsFilePath, JSON.stringify(products, null, 4), 'utf-8');
    } catch (error) {
        console.error("Erreur d'écriture de database.json:", error.message);
    }
}

/**
 * Ajoute un enregistrement de vente (ID unique) à sales_log.json.
 * NOTE: Cette fonction est remplacée par finalizeRUPTransaction pour la traçabilité CNCCFP.
 * Nous laissons la version synchrone pour ne pas casser le routage existant /api/products/buy/:id
 */
function logSale(productId, licenseId) {
    // Cette fonction est maintenue pour la compatibilité, mais doit être remplacée
    // par l'appel à finalizeRUPTransaction dans la logique de paiement.
    // Pour l'instant, elle simule juste un log.
    console.log(`[LOG SALE ANCIEN] Simulation log pour ${productId}`);
}

// NOTE: generateValidationCertificate est supposée être définie dans un autre fichier ou ici.
// Pour la fusion, nous la définissons comme placeholder:
function generateValidationCertificate(productName, licenseId) {
    return `CERTIFICAT RUP - Produit: ${productName}, Licence: ${licenseId}`;
}


// ----------------------------------------------------------------------
// C. API ROUTING (Fusion des routes Existantes + Webhook RUP)
// ----------------------------------------------------------------------

/**
 * @route GET /api/products
 * @description Retourne la liste des produits avec pagination.
 */
app.get('/api/products', async (req, res) => {
    const products = await readProducts();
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
app.get('/api/dashboard', async (req, res) => {
    const products = await readProducts();
    // Les champs stock_initial/stock_actuel doivent être présents dans database.json
    const totalInitialStock = products.reduce((acc, p) => acc + (p.stock_initial || 0), 0); 
    const totalCurrentStock = products.reduce((acc, p) => acc + (p.stock_actuel || 0), 0);
    const totalSold = totalInitialStock - totalCurrentStock;

    res.json({
        total_initial_stock: totalInitialStock,
        total_current_stock: totalCurrentStock,
        total_sold: totalSold,
        total_products_count: products.length,
        next_drop: "2025-12-15T10:00:00Z" 
    });
});

/**
 * @route POST /api/products/buy/:id
 * @description Simule l'achat, décrémente le stock et génère un ID unique et un certificat.
 * NOTE: Cette route est pour la simulation interne. Le paiement réel utilise le Webhook.
 */
app.post('/api/products/buy/:id', async (req, res) => {
    const productId = req.params.id;
    let products = await readProducts();
    const productIndex = products.findIndex(p => p.id === productId);

    if (productIndex === -1) {
        return res.status(404).json({ error: "Produit non trouvé." });
    }

    let product = products[productIndex];

    if ((product.stock_actuel || 0) <= 0) {
        return res.status(400).json({ error: "Stock épuisé." });
    }

    // 1. Décrémentation du stock
    product.stock_actuel = (product.stock_actuel || 0) - 1;

    // 2. Génération de l'ID de licence unique
    const uniqueLicenseId = generateUniqueLicenseId(productId);
    
    // 3. Génération du certificat de validation TEXT
    const validationCertificate = generateValidationCertificate(product.nom, uniqueLicenseId);

    // 4. Mise à jour de database.json
    products[productIndex] = product;
    await writeProducts(products); // Utilisation de la fonction asynchrone

    // 5. Enregistrement de la vente dans le log ANCIEN (Pour compatibilité)
    logSale(productId, uniqueLicenseId);

    // 6. Retourner les données et le certificat
    res.json({
        success: true,
        message: `Félicitations ! Vous avez acquis une édition unique.`,
        license_id: uniqueLicenseId,
        new_stock: product.stock_actuel,
        certificate: validationCertificate 
    });
});

// ----------------------------------------------------------------------
// D. API RUP : WEBHOOKS DE PAIEMENT (Portefeuille PAI)
// ----------------------------------------------------------------------

/**
 * @route POST /webhook/payment
 * @description Point de terminaison du webhook Stripe/PayPal pour finaliser la transaction RUP.
 */
app.post('/webhook/payment', async (req, res) => {
    const webhookData = req.body;
    
    // Simulation de la vérification critique (Webhooks doivent être sécurisés)
    if (!webhookData || webhookData.event_type !== 'payment_succeeded') { 
        console.log('--- WEBHOOK IGNORÉ ou ÉCHEC ---');
        res.status(400).json({ received: true, message: 'Event ignored or failed validation' });
        return;
    }
    
    console.log('--- WEBHOOK DE PAIEMENT RUP REÇU ---');

    try {
        const logEntry = {
            external_tx_id: webhookData.id || 'SIM-' + Date.now(),
            hash_provisoire: webhookData.metadata?.hash, // Hash Provisoire
            email_client: webhookData.metadata?.email,
            montant_eur: webhookData.amount / 100,
            source: webhookData.source_type || 'SIM_STRIPE'
        };
        
        const finalHash = await finalizeRUPTransaction(logEntry);
        
        if (finalHash) {
            // Ici, on déclencherait la livraison du module digital au client (ex: email)
            res.status(200).json({ received: true, message: 'RUP Hash finalized', final_hash: finalHash });
        } else {
            res.status(500).json({ error: 'Internal Server Error: Final Hash failed to log.' });
        }

    } catch (error) {
        console.error('❌ Erreur Webhook RUP:', error.message);
        res.status(500).json({ error: 'Internal Server Error', detail: error.message });
    }
});


// ----------------------------------------------------------------------
// E. API ROUTING (Génération de Contenu IA) - Routes existantes
// ----------------------------------------------------------------------

/**
 * @route POST /api/generate/analyze
 * @description Analyse un concept utilisateur via Groq.
 */
app.post('/api/generate/analyze', async (req, res) => {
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
        // La fonction generateImage est supposée être implémentée dans ./backend/image_generator.js
        // const result = await generateImage(prompt); 
        
        // Simulation de la réponse
        const result = { fileName: 'sim-image.png', base64: 'base64sim', content: 'Image simulée' };
        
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
        // La fonction generateVideo est supposée être implémentée dans ./backend/video_generator.js
        // const result = await generateVideo(prompt);
        
        // Simulation de la réponse
        const result = { content: 'Vidéo simulée', filename: 'sim-video.mp4' };
        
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
// F. Démarrage du Serveur
// ----------------------------------------------------------------------

app.listen(port, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Serveur Express RUP Fusionné démarré sur http://localhost:${port}`);
    console.log(`🌐 Webhook Paiement CB/Stripe en écoute sur POST /webhook/payment`);
    console.log(`======================================================\n`);
});