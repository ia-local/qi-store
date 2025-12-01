// docs/js/script.js

// 🚨 CORRECTION CRITIQUE : Importation explicite des fonctions exportées
import { initDashboard } from './dashboard.js';
import { initPagination } from './pagination.js';
import { initModals } from './modal.js';

const API_BASE_URL = 'http://localhost:5011/api';

/**
 * Initialise l'ensemble des modules JavaScript front-end.
 */
async function initializeApp() {
    console.log("Application démarrée. Initialisation des modules...");
    
    // 1. Initialisation du Dashboard
    // Nous n'avons plus besoin du "typeof" car l'import garantit que la fonction existe.
    try {
        await initDashboard();
        console.log("✅ Dashboard initialisé.");
    } catch (error) {
        console.error("❌ Erreur d'initialisation du Dashboard:", error);
    }

    // 2. Initialisation de la Pagination
    try { 
        await initPagination('product-list', 'pagination-controls'); 
        console.log("✅ Pagination initialisée.");
    } catch (error) {
        console.error("❌ Erreur d'initialisation de la Pagination:", error);
    }

    // 3. Initialisation des Modales
    try {
        initModals();
        console.log("✅ Modales initialisées.");
    } catch (error) {
         console.error("❌ Erreur d'initialisation des Modales:", error);
    }

    // 4. Gestionnaire d'événement de la NavBar IA / Modale IA (Logique API)
    setupConceptAnalysisModal();
}


/**
 * Configure la gestion de l'outil d'Analyse de Concept IA (Modale iaModal).
 */
function setupConceptAnalysisModal() {
    const analyzeButton = document.getElementById('analyze-button');
    const conceptInput = document.getElementById('concept-input');
    const analysisResult = document.getElementById('analysis-result')
    if (!analyzeButton || !conceptInput || !analysisResult) {
        console.error("Éléments de la modale IA non trouvés. Vérifiez index.html.");
        return;
    }

    analyzeButton.addEventListener('click', async () => {
        const concept = conceptInput.value.trim();

        if (concept.length < 10) {
            analysisResult.innerHTML = '<div class="text-danger">Veuillez décrire le concept plus en détail (min. 10 caractères).</div>';
            return;
        }

        // Affichage de l'état de chargement
        analyzeButton.disabled = true;
        analyzeButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyse en cours...';
        analysisResult.innerHTML = '<p class="text-center text-info">Connexion à Groq pour l\'analyse stratégique...</p>';

        try {
            const response = await fetch(`${API_BASE_URL}/generate/analyze`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ concept })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `Erreur serveur : ${response.status}`);
            }

            const data = await response.json();
            
            // Affichage du résultat formaté
            analysisResult.innerHTML = formatAnalysisResult(data.analysis);

        } catch (error) {
            console.error("Erreur Analyse IA:", error);
            analysisResult.innerHTML = `<div class="alert alert-danger">💥 Erreur d'analyse IA : ${error.message}</div>`;
        } finally {
            // Rétablissement du bouton
            analyzeButton.disabled = false;
            analyzeButton.innerHTML = '<i class="fas fa-search"></i> Analyser le Potentiel "WOW"';
        }
    });
}

/**
 * Formate le texte brut de l'analyse IA pour un meilleur affichage HTML.
 * @param {string} analysisText - Le texte de l'analyse brut retourné par Groq.
 * @returns {string} Le HTML formaté.
 */
function formatAnalysisResult(analysisText) {
    let html = analysisText;
    
    // Convertir les doubles sauts de ligne en paragraphes
    html = html.replace(/\n\s*\n/g, '</p><p>');
    
    // Gérer les titres ou les listes si possible (très basique)
    html = html.replace(/(\*\*.+?\*\*)/g, '<strong>$1</strong>');
    
    // Ajouter un conteneur P initial et final
    if (!html.startsWith('<p>')) {
        html = '<p>' + html;
    }
    if (!html.endsWith('</p>')) {
        html = html + '</p>';
    }
    
    return html;
}


// Lancement de l'application une fois que le DOM est complètement chargé
document.addEventListener('DOMContentLoaded', initializeApp);

// Rendre la fonction de formatage globalement disponible si nécessaire
window.formatAnalysisResult = formatAnalysisResult;