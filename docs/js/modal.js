// docs/js/modal.js

// API_BASE_URL est défini ici pour l'appel getProductDetails et handlePurchase
const API_BASE_URL = 'http://localhost:5011/api';

/**
 * Fonction utilitaire pour trouver un produit par son ID.
 */
async function getProductDetails(productId) {
    try {
        const response = await fetch(`${API_BASE_URL}/products?limit=1000`);
        const data = await response.json();
        return data.products.find(p => p.id === productId);
    } catch (error) {
        console.error("Erreur lors de la récupération des détails du produit:", error);
        return null;
    }
}

/**
 * Affiche la modale contenant le certificat de validation après l'achat.
 * @param {string} certificateText Le texte du certificat retourné par le serveur.
 */
function showCertificateModal(certificateText) {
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
                                <button class="btn btn-primary" onclick="navigator.clipboard.writeText('${certificateText.replace(/'/g, "\\'")}')">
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

    // Mettre à jour le contenu de la textarea (si elle existait déjà ou après la création)
    const textarea = certificateModal.querySelector('textarea');
    if (textarea) {
        textarea.value = certificateText;
        // Mettre à jour le bouton de copie pour le nouveau texte
        const copyButton = certificateModal.querySelector('.btn-primary');
        copyButton.onclick = () => {
            navigator.clipboard.writeText(certificateText)
                .then(() => {
                    copyButton.innerHTML = '<i class="fas fa-check"></i> Copié !';
                    setTimeout(() => copyButton.innerHTML = '<i class="fas fa-copy"></i> Copier la Licence', 2000);
                })
                .catch(err => console.error('Erreur de copie:', err));
        };
    }
    
    // Fermer la modale produit et ouvrir la modale certificat
    const productModalInstance = bootstrap.Modal.getInstance(document.getElementById('productModal'));
    if (productModalInstance) productModalInstance.hide();

    const bsModal = new bootstrap.Modal(certificateModal);
    bsModal.show();
}


/**
 * Ouvre et remplit la Modale de Détails du Produit.
 */
window.openProductModal = async function(productId) {
    let productModal = document.getElementById('productModal');
    
    // ... [Code de la génération dynamique de la modale si elle n'existe pas] ...
    if (!productModal) {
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
                            <button type="button" id="buyButton" class="btn btn-accent"><i class="fas fa-lock"></i> Valider la Clé et Acheter 1,00 €</button>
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
        const buyButton = document.getElementById('buyButton');
        const stockStatus = product.stock_actuel > 0 
                            ? `<span class="badge bg-success">En Stock (${product.stock_actuel}/${product.stock_initial})</span>`
                            : `<span class="badge bg-danger">ÉPUISÉ</span>`;
        
        // Mise en place du contenu de la modale avec les champs sécurité
        modalBody.innerHTML = `
            <div class="row">
                <div class="col-md-5 text-center">
                    <img src="${product.image_url}" class="img-fluid rounded shadow-sm mb-3" alt="${product.nom}">
                    <div class="lead fw-bold text-accent"><i class="fas fa-key"></i> Clé d'Accès Sécurisée</div>
                </div>
                <div class="col-md-7">
                    <h2>${product.nom}</h2>
                    <p class="text-muted">${product.categorie}</p>
                    <p>${product.description}</p>
                    <hr>
                    <p class="lead fw-bold">Unicité garantie : **Copie non permise.**</p>
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h3 class="fw-bolder text-accent">1,00 €</h3>
                        ${stockStatus}
                    </div>

                    <div class="input-group">
                        <span class="input-group-text"><i class="fas fa-unlock-alt"></i></span>
                        <input type="text" id="security-key-input" class="form-control" placeholder="Entrez la clé de sécurité (Simulée: 'ARTISTE')">
                    </div>
                </div>
            </div>
        `;
        
        // Mettre à jour le bouton d'achat et la logique de sécurité
        if (product.stock_actuel > 0) {
            buyButton.classList.remove('disabled');
            buyButton.innerHTML = `<i class="fas fa-lock"></i> Valider et Acheter 1,00 €`;
            // 🚨 FIX: S'assurer que handlePurchase est appelée avec la bonne logique
            buyButton.onclick = () => handlePurchase(product.id, product.nom); 
        } else {
            buyButton.classList.add('disabled');
            buyButton.innerHTML = `<i class="fas fa-times-circle"></i> Épuisé`;
        }
        
    } else {
        modalBody.innerHTML = `<p class="text-center text-danger">Détails du produit introuvables.</p>`;
    }
    
    const bsModal = new bootstrap.Modal(productModal);
    bsModal.show();
}


/**
 * Gère la validation de la clé de sécurité et la tentative d'achat via l'API.
 */
async function handlePurchase(productId, productName) {
    const keyInput = document.getElementById('security-key-input');
    const key = keyInput ? keyInput.value.trim() : '';
    const buyButton = document.getElementById('buyButton');
    
    // Logique de Sécurité (SIMULATION)
    const requiredKey = 'ARTISTE'; 

    if (key.toUpperCase() !== requiredKey) {
        alert("Clé de sécurité incorrecte. Veuillez vérifier la clé.");
        keyInput.classList.add('is-invalid');
        return;
    }

    keyInput.classList.remove('is-invalid');
    buyButton.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Achat & Génération ID...`;
    buyButton.disabled = true;

    try {
        // APPEL DE L'API DE VENTE
        const response = await fetch(`${API_BASE_URL}/products/buy/${productId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Échec de l'achat.");
        }

        // Succès : Afficher le certificat
        showCertificateModal(result.certificate);
        
        // Rafraîchir le dashboard et la pagination après l'achat
        // (Vérifiez si ces fonctions sont attachées à window dans script.js ou si elles sont des imports)
        if (window.initDashboard) window.initDashboard();
        if (window.initPagination) window.initPagination('product-list', 'pagination-controls'); 

    } catch (error) {
        alert(`❌ Erreur lors de l'achat: ${error.message}`);
    } finally {
        buyButton.innerHTML = `<i class="fas fa-lock"></i> Valider et Acheter 1,00 €`;
        buyButton.disabled = false;
    }
}


/**
 * Initialise les modales et configure le trigger pour la NavBar IA.
 */
export function initModals() {
    console.log("Configuration des Modales (loginModal, iaModal).");
    
    // Gestionnaire pour la Modale IA (pour focus sur l'input)
    const iaModalElement = document.getElementById('iaModal');
    if (iaModalElement) {
        iaModalElement.addEventListener('shown.bs.modal', function () {
            // Focus sur le champ de texte lors de l'ouverture
            document.getElementById('concept-input')?.focus(); 
        });
    }
}