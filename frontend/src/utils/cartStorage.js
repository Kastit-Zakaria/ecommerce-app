// Clé de stockage du panier dans le navigateur
export const STR_CART_KEY = 'sera-cart';

// Quantité maximale d'une ligne du panier (garde-fou contre une valeur absurde)
export const INT_MAX_QUANTITY = 99;

// fNormalizeCart : nettoie une liste de lignes de panier
// Reçoit : tbRawItems (n'importe quelle valeur lue dans le navigateur)
// Renvoie : une liste de lignes { intProductId, intSizeId, intQuantity } valides, sans doublon
// Pourquoi : le stockage du navigateur peut être modifié à la main ; on ne garde que des identifiants et des quantités entières
export const fNormalizeCart = (tbRawItems) => {
    if (!Array.isArray(tbRawItems)) {
        return [];
    }

    const tbItems = [];
    tbRawItems.forEach((objRaw) => {
        if (objRaw === null || typeof objRaw !== 'object') {
            return;
        }
        const { intProductId, intSizeId, intQuantity } = objRaw;
        if (!Number.isInteger(intProductId) || intProductId < 1) {
            return;
        }
        if (!Number.isInteger(intSizeId) || intSizeId < 1) {
            return;
        }
        if (!Number.isInteger(intQuantity) || intQuantity < 1) {
            return;
        }

        const objExisting = tbItems.find((objItem) => {
            return objItem.intProductId === intProductId && objItem.intSizeId === intSizeId;
        });
        if (objExisting) {
            objExisting.intQuantity = Math.min(objExisting.intQuantity + intQuantity, INT_MAX_QUANTITY);
        } else {
            tbItems.push({ intProductId, intSizeId, intQuantity: Math.min(intQuantity, INT_MAX_QUANTITY) });
        }
    });

    return tbItems;
};

// fReadCart : lit le panier mémorisé dans le navigateur
// Reçoit : rien
// Renvoie : la liste des lignes du panier (vide si rien n'est mémorisé ou si le contenu est illisible)
// Pourquoi : retrouver son panier d'une visite à l'autre
export const fReadCart = () => {
    try {
        const strStored = localStorage.getItem(STR_CART_KEY);
        if (strStored === null) {
            return [];
        }
        return fNormalizeCart(JSON.parse(strStored));
    } catch {
        return [];
    }
};

// fSaveCart : mémorise le panier dans le navigateur (identifiants et quantités uniquement, jamais de prix)
// Reçoit : tbItems (la liste des lignes du panier)
// Renvoie : rien
// Pourquoi : conserver le panier d'une page à l'autre et après un rechargement ; un panier vide efface la clé
export const fSaveCart = (tbItems) => {
    try {
        if (tbItems.length === 0) {
            localStorage.removeItem(STR_CART_KEY);
        } else {
            localStorage.setItem(STR_CART_KEY, JSON.stringify(tbItems));
        }
    } catch {
        console.error('Impossible de mémoriser le panier.');
    }
};
