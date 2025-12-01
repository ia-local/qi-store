// docs/js/pagination.js - Fichier Corrigé

const API_URL_PRODUCTS = 'http://localhost:5011/api/products';
const PRODUCTS_PER_PAGE = 3; 

// 🚨 CORRECTION CRITIQUE : Déclaration des variables au niveau du module
let currentPage = 1;
let totalPages = 1;
let productListElement;
let paginationControlsElement;

/**
 * Crée la carte HTML (Bootstrap Card) pour un produit.
 * @param {Object} product - L'objet produit.
 * @returns {string} Le HTML de la carte.
 */
function createProductCard(product) {
    const stockPercent = ((product.stock_actuel / product.stock_initial) * 100).toFixed(0);
    const badgeClass = product.stock_actuel <= 10 ? 'bg-danger' : (product.stock_actuel <= 50 ? 'bg-warning' : 'bg-success');
    
    // Ajout du CADENAS dans le bouton
    return `
        <div class="col-md-6 col-lg-4 mb-4">
            <div class="card h-100 shadow-sm">
                <img src="${product.image_url}" class="card-img-top" alt="Image de ${product.nom}" style="height: 200px; object-fit: cover;">
                <div class="card-body d-flex flex-column">
                    <span class="badge ${badgeClass} mb-2 align-self-start">Stock: ${product.stock_actuel}</span>
                    <h5 class="card-title">${product.nom}</h5>
                    <p class="card-text text-muted small">${product.description.substring(0, 80)}...</p>
                    <div class="mt-auto">
                        <div class="progress mb-2" style="height: 8px;">
                            <div class="progress-bar bg-info" role="progressbar" style="width: ${100 - stockPercent}%" aria-valuenow="${100 - stockPercent}" aria-valuemin="0" aria-valuemax="100"></div>
                        </div>
                        <p class="lead fw-bold mb-2">Prix Fixe : <span class="text-accent">1,00 €</span></p>
                        <button class="btn btn-dark w-100" 
                                data-product-id="${product.id}"
                                onclick="window.openProductModal('${product.id}')">
                            <i class="fas fa-lock"></i> Découvrir et Acheter
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

/**
 * Construit les contrôles de pagination.
 */
function renderPaginationControls() {
    paginationControlsElement.innerHTML = '';
    
    // Bouton Précédent
    paginationControlsElement.innerHTML += `
        <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" data-page="${currentPage - 1}"><i class="fas fa-arrow-left"></i></a>
        </li>
    `;

    // Liens numériques
    for (let i = 1; i <= totalPages; i++) {
        paginationControlsElement.innerHTML += `
            <li class="page-item ${currentPage === i ? 'active' : ''}">
                <a class="page-link" href="#" data-page="${i}">${i}</a>
            </li>
        `;
    }

    // Bouton Suivant
    paginationControlsElement.innerHTML += `
        <li class="page-item ${currentPage === totalPages ? 'disabled' : ''}">
            <a class="page-link" href="#" data-page="${currentPage + 1}"><i class="fas fa-arrow-right"></i></a>
        </li>
    `;
    
    // Gestionnaire d'événements pour cliquer sur un lien de page
    paginationControlsElement.querySelectorAll('.page-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const newPage = parseInt(e.target.dataset.page);
            if (newPage > 0 && newPage <= totalPages && newPage !== currentPage) {
                fetchProducts(newPage);
            }
        });
    });
}

/**
 * Récupère et affiche les produits pour une page donnée.
 * @param {number} page - Le numéro de la page à charger.
 */
async function fetchProducts(page = 1) {
    productListElement.innerHTML = `<p class="text-center text-primary"><i class="fas fa-spinner fa-spin"></i> Chargement des éditions limitées...</p>`;
    
    try {
        const response = await fetch(`${API_URL_PRODUCTS}?page=${page}&limit=${PRODUCTS_PER_PAGE}`);
        if (!response.ok) throw new Error('Erreur API Produits');
        
        const data = await response.json();
        
        currentPage = data.currentPage;
        totalPages = data.totalPages;
        
        // Affichage des produits
        productListElement.innerHTML = data.products.map(createProductCard).join('');
        
        // Construction de la pagination
        renderPaginationControls();
        
    } catch (error) {
        productListElement.innerHTML = `<p class="text-center text-danger">⚠️ Problème de connexion aux éditions. Veuillez vérifier le serveur.</p>`;
        console.error("Pagination Error:", error);
    }
}


/**
 * Initialise le module de pagination.
 * @param {string} productListId - ID du conteneur de la liste des produits.
 * @param {string} paginationControlsId - ID du conteneur des contrôles de pagination.
 */
export async function initPagination(productListId, paginationControlsId) {
    // 🚨 productListElement est maintenant définie au niveau du module.
    productListElement = document.getElementById(productListId);
    paginationControlsElement = document.getElementById(paginationControlsId);
    
    if (!productListElement || !paginationControlsElement) {
        console.error("Conteneurs de pagination/produits non trouvés.");
        return;
    }
    
    await fetchProducts(currentPage);
}