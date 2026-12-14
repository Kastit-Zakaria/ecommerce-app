// Tarifs en centimes pour éviter les erreurs d'arrondi. Configuration de la démo uniquement.
export const objTarifsLivraisonDemo = { intSeuilGratuit: 5000, intFraisStandard: 495 };
export const tbCommandesDemo = [
    { strId: 'DEMO-001', intSousTotal: 3490, strStatut: 'En préparation' },
    { strId: 'DEMO-002', intSousTotal: 5000, strStatut: 'Expédiée', strSuivi: 'SERA-DEMO-002' },
];

// fCalculerFraisLivraison : calcule les frais standard à partir du sous-total en centimes.
export const fCalculerFraisLivraison = (intSousTotal, objTarifs = objTarifsLivraisonDemo) =>
    intSousTotal >= objTarifs.intSeuilGratuit ? 0 : objTarifs.intFraisStandard;

// fValiderAdresseLivraison : vérifie le format, pas l'existence de l'adresse en Belgique.
export const fValiderAdresseLivraison = ({ strRue, strNumero, strCodePostal, strVille }) => ({
    strRue: strRue.trim() ? '' : 'Indiquez la rue.',
    strNumero: strNumero.trim() ? '' : 'Indiquez le numéro.',
    strCodePostal: /^[1-9]\d{3}$/.test(strCodePostal.trim()) ? '' : 'Saisissez un code postal belge à quatre chiffres.',
    strVille: strVille.trim() ? '' : 'Indiquez la commune.',
});
