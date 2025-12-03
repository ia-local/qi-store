// docs/js/modal.js

// L'URL de base pour communiquer avec le backend
const API_BASE_URL = 'http://localhost:5011/api';

/**
 * Fonction utilitaire pour trouver un produit par son ID.
 * @param {string} productId L'ID du produit.
 * @returns {Promise<Object|null>} Les détails du produit.
 */
async function getProductDetails(productId) {
    try {
        const response = await fetch(`${API_BASE_URL}/products?limit=1000`);
        const data = await response.json();
        // Le prix est forcé à 1.00€ pour la stratégie "qi-store"
        const product = data.products.find(p => p.id === productId);
        if (product) {
            product.prix = 1.00; 
        }
        return product;
    } catch (error) {
        console.error("Erreur lors de la récupération des détails du produit:", error);
        return null;
    }
}

/**
 * Affiche la modale contenant le certificat de validation après l'achat.
 * Cette fonction sera appelée par la page de succès (success.html) post-Stripe.
 * @param {string} certificateText Le texte du certificat (Hash Code) retourné par le serveur.
 */
export function showCertificateModal(certificateText) {
    let certificateModal = document.getElementById('certificateModal');

    if (!certificateModal) {
        // Génération dynamique de la modale de certificat
        document.body.insertAdjacentHTML('beforeend', `
            <div class="modal fade" id="certificateModal" tabindex="-1" aria-labelledby="certificateModalLabel" aria-hidden="true">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header bg-success text-white">
                            <h5 class="modal-title" id="certificateModalLabel"><i class="fas fa-check-circle"></i> Achat Validé & Certificat d'Unicité</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <p class="lead">Votre édition unique est prête. Conservez votre clé de licence !</p>
                            <textarea class="form-control" rows="12" readonly>${certificateText}</textarea>
                            <div class="mt-3 text-center">
                                <button class="btn btn-primary btn-copy-license">
                                    <i class="fas fa-copy"></i> Copier la Licence
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `);
        certificateModal = document.getElementById('certificateModal');
    }

    // Mise à jour du contenu et de la logique de copie
    const textarea = certificateModal.querySelector('textarea');
    const copyButton = certificateModal.querySelector('.btn-copy-license');

    if (textarea) {
        textarea.value = certificateText;
        copyButton.onclick = () => {
            navigator.clipboard.writeText(certificateText)
                .then(() => {
                    copyButton.innerHTML = '<i class="fas fa-check"></i> Copié !';
                    setTimeout(() => copyButton.innerHTML = '<i class="fas fa-copy"></i> Copier la Licence', 2000);
                })
                .catch(err => console.error('Erreur de copie:', err));
        };
    }
    
    // Fermer la modale produit si elle est ouverte et ouvrir la modale certificat
    const productModalInstance = bootstrap.Modal.getInstance(document.getElementById('productModal'));
    if (productModalInstance) productModalInstance.hide();

    const bsModal = new bootstrap.Modal(certificateModal);
    bsModal.show();
}


/**
 * 🚨 NOUVELLE FONCTION : Gère l'ajout direct d'un produit au panier.
 * @param {string} productId - L'ID du produit à acheter.
 * @param {object} productDetails - Les détails complets du produit.
 * @param {HTMLElement} addButton - L'élément bouton pour gérer l'état de chargement.
 */
async function handleAddToCartAndOpen(productId, productDetails, addButton) {
    
    // Remplacement de la logique de vérification de clé
    addButton.innerHTML = `<i class="fas fa-cart-plus"></i> Ajout en cours...`;
    addButton.disabled = true;

    // L'ajout au panier est géré par la fonction globale exposée par script.js (via import de cart.js)
    if (window.addToCart) {
        window.addToCart(productDetails);
        
        // Fermer la modale produit 
        const productModalInstance = bootstrap.Modal.getInstance(document.getElementById('productModal'));
        if (productModalInstance) productModalInstance.hide();
        
        // La modale panier (cartModal) s'ouvre automatiquement dans addToCart
    } else {
        alert("Erreur: Le module de panier n'est pas chargé (addToCart manquant).");
    }
    
    // Rétablir l'état du bouton en cas d'échec ou de retour
    addButton.disabled = false;
    addButton.innerHTML = `<i class="fas fa-cart-plus"></i> Ajouter au Panier ${productDetails.prix.toFixed(2)} €`;
}


/**
 * Ouvre et remplit la Modale de Détails du Produit.
 * @param {string} productId L'ID du produit à afficher.
 */
window.openProductModal = async function(productId) {
    let productModal = document.getElementById('productModal');
    
    if (!productModal) {
        // Génération dynamique de la modale si elle n'existe pas
        document.body.insertAdjacentHTML('beforeend', `
            <div class="modal fade" id="productModal" tabindex="-1" aria-labelledby="productModalLabel" aria-hidden="true">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="productModalLabel">Détails de l'Édition Sécurisée</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body" id="productModalBody">
                            </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fermer</button>
                            <button type="button" id="addToCartButton" class="btn btn-accent"><i class="fas fa-cart-plus"></i> Ajouter au Panier 1,00 €</button>
                        </div>
                    </div>
                </div>
            </div>
        `);
        productModal = document.getElementById('productModal');
    }

    const modalBody = document.getElementById('productModalBody');
    modalBody.innerHTML = `<p class="text-center"><i class="fas fa-spinner fa-spin"></i> Chargement des détails...</p>`;
    
    const product = await getProductDetails(productId);
    
    if (product) {
        const addButton = document.getElementById('addToCartButton'); // 🚨 Changement d'ID du bouton
        const stockStatus = product.stock_actuel > 0 
                            ? `<span class="badge bg-success">En Stock (${product.stock_actuel}/${product.stock_initial})</span>`
                            : `<span class="badge bg-danger">ÉPUISÉ</span>`;
        
        // Mise en place du contenu de la modale (SUPPRESSION de l'input de clé sécurisée)
        modalBody.innerHTML = `
            <div class="row">
                <div class="col-md-5 text-center">
                    <img src="${product.image_url}" class="img-fluid rounded shadow-sm mb-3" alt="${product.nom}">
                    <div class="lead fw-bold text-accent"><i class="fas fa-key"></i> Clé d'Accès Cryptée</div>
                </div>
                <div class="col-md-7">
                    <h2>${product.nom}</h2>
                    <p class="text-muted">${product.categorie}</p>
                    <p>${product.description}</p>
                    <hr>
                    <p class="lead fw-bold">Unicité garantie : **Copie non permise.**</p>
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h3 class="fw-bolder text-accent">${product.prix.toFixed(2)} €</h3>
                        ${stockStatus}
                    </div>
                    <p class="small text-info"><i class="fas fa-envelope"></i> Votre clé sécurisée unique (Hash Code) sera envoyée par email immédiatement après la validation du paiement.</p>
                </div>
            </div>
        `;
        
        // Mettre à jour le bouton d'ajout au panier
        if (product.stock_actuel > 0) {
            addButton.classList.remove('disabled');
            addButton.innerHTML = `<i class="fas fa-cart-plus"></i> Ajouter au Panier ${product.prix.toFixed(2)} €`;
            // Lier au nouveau flux: Ajout au panier -> Ouverture Modale Panier
            addButton.onclick = () => handleAddToCartAndOpen(product.id, product, addButton); 
        } else {
            addButton.classList.add('disabled');
            addButton.innerHTML = `<i class="fas fa-times-circle"></i> Épuisé`;
        }
        
    } else {
        modalBody.innerHTML = `<p class="text-center text-danger">Détails du produit introuvables.</p>`;
    }
    
    const bsModal = new bootstrap.Modal(productModal);
    bsModal.show();
}


/**
 * Initialise les modales et configure le trigger pour la NavBar IA.
 */
export function initModals() {
    console.log("Configuration des Modales (loginModal, iaModal, productModal, certificateModal).");
    
    // Rendre la fonction showCertificateModal disponible globalement pour la page success.html
    window.showCertificateModal = showCertificateModal;
    
    // Gestionnaire pour la Modale IA (pour focus sur l'input)
    const iaModalElement = document.getElementById('iaModal');
    if (iaModalElement) {
        iaModalElement.addEventListener('shown.bs.modal', function () {
            document.getElementById('concept-input')?.focus(); 
        });
    }
}