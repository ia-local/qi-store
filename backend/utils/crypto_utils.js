// backend/utils/crypto_utils.js

import CryptoJS from 'crypto-js';

/**
 * Génère un identifiant unique (hash) destiné à être la "licence" du produit vendu.
 * @param {string} productId - L'ID du produit (ex: sv-001).
 * @returns {string} Un hash SHA256 abrégé (16 caractères) pour l'exemplaire vendu.
 */
export function generateUniqueLicenseId(productId) {
    const timestamp = Date.now().toString();
    // Utiliser un jeton plus long pour renforcer l'unicité
    const randomToken = Math.random().toString(36).substring(2, 16); 
    
    const dataToHash = `${productId}-${timestamp}-${randomToken}`;
    
    // Hachage en SHA256 et conversion en chaîne hexadécimale
    const hash = CryptoJS.SHA256(dataToHash).toString(CryptoJS.enc.Hex);
    
    // Retourne les 16 premiers caractères en majuscules pour la lisibilité
    return hash.substring(0, 16).toUpperCase();
}

/**
 * Génère un message de validation simple et lisible pour le client.
 * Ce message contient la clé unique.
 * @param {string} productName - Nom du produit acheté.
 * @param {string} licenseId - L'ID de licence unique généré.
 * @returns {string} Le message TEXT formaté (certificat de validation).
 */
export function generateValidationCertificate(productName, licenseId) {
    const validationMessage = 
`*******************************************
✅ CERTIFICAT D'ACQUISITION D'ÉDITION UNIQUE
*******************************************

Félicitations pour l'acquisition de :
> Produit: ${productName}
> Prix: 1.00 € (Édition Limitée)

Votre LICENCE D'ACCÈS UNIQUE :
[ ${licenseId} ]

--- Instructions Importantes ---
1. Cette clé garantit l'authenticité et l'unicité de votre exemplaire.
2. Elle est nécessaire pour l'activation ou l'accès au support technique.
3. Ne partagez JAMAIS cette clé. Elle est liée à votre compte.

(Ceci est un produit numérique unique. Date d'émission: ${new Date().toISOString()})
*******************************************`;

    return validationMessage;
}