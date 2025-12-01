// server.js

import 'dotenv/config'; // Pour charger les variables d'environnement (GEMINI_API_KEY, GROQ_API_KEY)
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import Groq from 'groq-sdk';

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

// Middleware
app.use(cors()); // Autoriser les requêtes cross-origin
app.use(express.json()); // Pour parser le corps des requêtes JSON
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
        // Utilise la variable productsFilePath déclarée UNICUEMENT ci-dessus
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
 */
function logSale(productId, licenseId) {
    try {
        let salesLog = [];
        // Utilise la variable salesLogPath déclarée UNICUEMENT ci-dessus
        if (fs.existsSync(salesLogPath)) {
            const data = fs.readFileSync(salesLogPath, 'utf-8');
            salesLog = JSON.parse(data);
        }

        const saleRecord = {
            productId: productId,
            licenseId: licenseId,
            timestamp: new Date().toISOString()
        };

        salesLog.push(saleRecord);
        fs.writeFileSync(salesLogPath, JSON.stringify(salesLog, null, 4), 'utf-8');

    } catch (error) {
        console.error("Erreur d'écriture de sales_log.json:", error.message);
    }
}


// ----------------------------------------------------------------------
// B. API ROUTING (Produits, Dashboard, Ventes)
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
 * @route POST /api/products/buy/:id
 * @description Simule l'achat, décrémente le stock et génère un ID unique et un certificat.
 */
app.post('/api/products/buy/:id', (req, res) => {
    const productId = req.params.id;
    let products = readProducts();
    const productIndex = products.findIndex(p => p.id === productId);

    if (productIndex === -1) {
        return res.status(404).json({ error: "Produit non trouvé." });
    }

    let product = products[productIndex];

    if (product.stock_actuel <= 0) {
        return res.status(400).json({ error: "Stock épuisé." });
    }

    // 1. Décrémentation du stock
    product.stock_actuel -= 1;

    // 2. Génération de l'ID de licence unique (CryptoJS)
    const uniqueLicenseId = generateUniqueLicenseId(productId);
    
    // 3. Génération du certificat de validation TEXT
    const validationCertificate = generateValidationCertificate(product.nom, uniqueLicenseId);

    // 4. Mise à jour de database.json
    products[productIndex] = product;
    writeProducts(products);

    // 5. Enregistrement de la vente dans le log
    logSale(productId, uniqueLicenseId);

    // 6. Retourner les données et le certificat
    res.json({
        success: true,
        message: `Félicitations ! Vous avez acquis une édition unique.`,
        license_id: uniqueLicenseId,
        new_stock: product.stock_actuel,
        // NOUVEAU: Le certificat complet en texte
        certificate: validationCertificate 
    });
});
// ----------------------------------------------------------------------
// C. API ROUTING (Génération de Contenu IA)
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
// D. Démarrage du Serveur
// ----------------------------------------------------------------------

app.listen(port, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Serveur Express démarré sur http://localhost:${port}`);
    console.log(`🌐 Application statique accessible via /docs/index.html`);
    console.log(`======================================================\n`);
});