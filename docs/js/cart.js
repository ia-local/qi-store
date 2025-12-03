// docs/js/cart.js

// L'URL de base pour communiquer avec le backend
const API_BASE_URL = 'http://localhost:5011/api';

// État local du panier (simple pour l'édition unique à 1€)
let cart = [];

/**
 * Initialise la modale du panier dans le DOM si elle n'existe pas.
 */
function initCartModalStructure() {
    if (!document.getElementById('cartModal')) {
        document.body.insertAdjacentHTML('beforeend', `
            <div class="modal fade" id="cartModal" tabindex="-1" aria-labelledby="cartModalLabel" aria-hidden="true">
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header bg-dark text-white">
                            <h5 class="modal-title" id="cartModalLabel"><i class="fas fa-shopping-cart"></i> Votre Panier (Édition Unique)</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body" id="cartModalBody">
                            </div>
                        <div class="modal-footer justify-content-between">
                            <p class="mb-0 fw-bold">Total : <span id="cartTotal">0,00 €</span></p>
                            <button type="button" id="checkoutButton" class="btn btn-success" disabled>
                                <i class="fas fa-credit-card"></i> Payer avec Stripe
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `);
    }
}

/**
 * Ouvre la modale du panier et met à jour son contenu.
 */
export function openCartModal() {
    initCartModalStructure();
    renderCartContent();
    const bsModal = new bootstrap.Modal(document.getElementById('cartModal'));
    bsModal.show();
}

/**
 * Ajoute un produit au panier (ou le met à jour si déjà présent).
 * Pour notre modèle 1€ unique, le panier contient au maximum 1 article.
 * @param {object} product - Les détails du produit.
 */
export function addToCart(product) {
    // Si l'article n'est pas déjà dans le panier (gestion 1 seule édition unique)
    if (cart.length === 0 || cart[0].id !== product.id) {
        cart = [{ ...product, quantity: 1 }];
        console.log(`Produit ${product.nom} ajouté au panier.`);
    } else {
         console.log(`Produit ${product.nom} déjà dans le panier. Non ajouté.`);
    }
    
    // Après ajout, on peut ouvrir directement la modale pour le client
    openCartModal();
}

/**
 * Met à jour le contenu HTML de la modale du panier.
 */
function renderCartContent() {
    const body = document.getElementById('cartModalBody');
    const totalSpan = document.getElementById('cartTotal');
    const checkoutBtn = document.getElementById('checkoutButton');
    
    if (cart.length === 0) {
        body.innerHTML = '<p class="text-center text-muted">Votre panier est vide.</p>';
        totalSpan.textContent = '0,00 €';
        checkoutBtn.disabled = true;
    } else {
        const product = cart[0];
        const price = parseFloat(product.prix || 1.00).toFixed(2);
        
        body.innerHTML = `
            <div class="d-flex align-items-center mb-3 border-bottom pb-3">
                <img src="${product.image_url}" alt="${product.nom}" class="rounded me-3" style="width: 60px; height: 60px; object-fit: cover;">
                <div>
                    <h6 class="mb-0">${product.nom}</h6>
                    <small class="text-muted">Édition Unique (Licence)</small>
                </div>
                <span class="ms-auto fw-bold">${price} €</span>
            </div>
            
            <p class="small text-danger"><i class="fas fa-exclamation-triangle"></i> L'achat finalise la génération de votre licence unique (Hash Code) et l'envoi d'un email de validation.</p>
        `;
        
        totalSpan.textContent = `${price} €`;
        checkoutBtn.disabled = false;
        
        // Attacher l'événement de paiement au bouton de validation
        checkoutBtn.onclick = () => handleCheckout(product.id, checkoutBtn);
    }
}

/**
 * Fonction pour gérer le lancement du processus de paiement Stripe.
 * @param {string} productId - L'ID du produit à acheter.
 * @param {HTMLElement} buttonElement - Le bouton de validation du panier.
 */
async function handleCheckout(productId, buttonElement) {
    buttonElement.disabled = true;
    buttonElement.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Préparation du paiement...';

    // 1. Appel au backend pour créer la session Stripe Checkout
    try {
        const response = await fetch(`${API_BASE_URL}/create-checkout-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Erreur serveur : ${response.status}`);
        }

        const data = await response.json();
        
        // 2. Redirection vers l'URL de paiement Stripe
        if (data.url) {
            const cartModalInstance = bootstrap.Modal.getInstance(document.getElementById('cartModal'));
            if (cartModalInstance) cartModalInstance.hide();
            
            window.location.href = data.url;
        } else {
            throw new Error("URL de session de paiement non reçue.");
        }

    } catch (error) {
        console.error("Échec du processus de paiement:", error);
        alert(`Erreur de paiement : ${error.message}`);
    } finally {
        buttonElement.disabled = false;
        buttonElement.innerHTML = '<i class="fas fa-credit-card"></i> Payer avec Stripe';
    }
}


// ----------------------------------------------------------------------
// 📧 Simulation d'Envoi d'Email (Backend Requis)
// ----------------------------------------------------------------------

/**
 * SIMULATION : Envoie une notification par email avec le Hash Code (licence).
 * 🚨 Cette fonction NE DOIT PAS être appelée côté client en production. 
 * Elle doit être exécutée par le Webhook Stripe (server.js) après validation du paiement.
 * * @param {string} email L'email de l'acheteur (récupéré via la session Stripe).
 * @param {string} hashId Le Hash Code unique (licence) généré par le serveur.
 * @param {string} productName Le nom de l'édition achetée.
 */
export function sendLicenseEmail(email, hashId, productName) {
    console.log(`🚨 Appel API d'envoi d'email simulé:`);
    console.log(`   Destinataire: ${email}`);
    console.log(`   Objet: Votre Licence Unique pour ${productName}`);
    console.log(`   Contenu: Votre Hash Code est: ${hashId}`);
    
    // En production, vous auriez ici un appel à une API d'email (ex: SendGrid, Nodemailer, etc.)
    /*
    fetch(`${API_BASE_URL}/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, hashId, productName })
    });
    */
}