// docs/js/dashboard.js

/**
 * Calcule le temps restant jusqu'à une date cible et formate le résultat (Jours:H:M:S).
 * @param {string} targetDate - Date cible au format ISO.
 * @returns {string} Le temps restant formaté.
 */
function calculateTimeRemaining(targetDate) {
    const target = new Date(targetDate).getTime();
    const now = new Date().getTime();
    const distance = target - now;

    if (distance < 0) {
        return "Lancement en cours !";
    }

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    return `${days}j : ${String(hours).padStart(2, '0')}h : ${String(minutes).padStart(2, '0')}m : ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Met à jour le compteur d'urgence dans l'aside droite.
 * @param {string} nextDropDate - La date du prochain lancement.
 */
function updateStockCounter(nextDropDate) {
    const counterElement = document.querySelector('#stock-counter .h2');
    if (!counterElement) return;

    // Met à jour immédiatement puis toutes les secondes
    const update = () => {
        counterElement.textContent = calculateTimeRemaining(nextDropDate);
    };

    update();
    setInterval(update, 1000);
}

/**
 * Initialise le tableau de bord en récupérant les données de l'API.
 */
export async function initDashboard() {
    const dashboardSummary = document.getElementById('dashboard-summary');
    if (!dashboardSummary) return;

    try {
        const response = await fetch('http://localhost:5011/api/dashboard');
        if (!response.ok) throw new Error('Erreur API Dashboard');
        
        const data = await response.json();

        // 1. Mise à jour de la section principale (#dashboard-summary)
        const totalProductsCount = data.total_products_count;
        const totalSold = data.total_sold;
        const totalCurrentStock = data.total_current_stock;
        const totalInitialStock = data.total_initial_stock;
        
        // Calcul du pourcentage vendu pour la barre de progression
        const percentSold = ((totalSold / totalInitialStock) * 100).toFixed(1);

        dashboardSummary.innerHTML = `
            <div class="row text-center mt-3">
                <div class="col-md-4 mb-3">
                    <div class="p-2 border rounded">
                        <h3 class="h5 text-secondary">Produits Rares en Ligne</h3>
                        <p class="h1 text-primary">${totalProductsCount}</p>
                    </div>
                </div>
                <div class="col-md-4 mb-3">
                    <div class="p-2 border rounded">
                        <h3 class="h5 text-secondary">Éditions Vendues</h3>
                        <p class="h1 text-accent">${totalSold}</p>
                    </div>
                </div>
                <div class="col-md-4 mb-3">
                    <div class="p-2 border rounded">
                        <h3 class="h5 text-secondary">Stock Actuel Total</h3>
                        <p class="h1 text-success">${totalCurrentStock}</p>
                    </div>
                </div>
            </div>
            <div class="mt-4">
                <div class="progress" style="height: 30px;">
                    <div class="progress-bar bg-warning" role="progressbar" style="width: ${percentSold}%" aria-valuenow="${percentSold}" aria-valuemin="0" aria-valuemax="100">
                        ${percentSold}% Vendu
                    </div>
                </div>
            </div>
        `;
        
        // 2. Mise à jour du compteur d'urgence (Aside droite)
        updateStockCounter(data.next_drop);

    } catch (error) {
        dashboardSummary.innerHTML = `<div class="alert alert-danger">Impossible de charger les données du dashboard : ${error.message}</div>`;
        console.error("Dashboard Error:", error);
    }
}