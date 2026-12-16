import { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import About from './pages/About';
import MentionsLegales from './pages/MentionsLegales';
import Cgv from './pages/Cgv';
import Confidentialite from './pages/Confidentialite';
import Cookies from './pages/Cookies';
import MonCompte from './pages/MonCompte';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import CheckoutConfirmation from './pages/CheckoutConfirmation';
import CheckoutFailure from './pages/CheckoutFailure';
import MemberRoute from './components/MemberRoute';
import CookieBanner from './components/CookieBanner';
import ScrollToTop from './components/ScrollToTop';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';

// App : composant racine, il porte la catégorie choisie et déclare les routes
// Reçoit : rien
// Renvoie : le JSX de toute l'application
// Pourquoi : partager la catégorie sélectionnée entre l'en-tête et la page d'accueil
const App = () => {
    const [objSelectedCategory, fSetObjSelectedCategory] = useState(null);
    const [blCookieSettingsOpen, fSetBlCookieSettingsOpen] = useState(false);

    return (
        <CartProvider>
            <AuthProvider>
                <BrowserRouter>
                    {/* Placé avant les routes : son effet passe avant celui de Home (descente vers les produits) */}
                    <ScrollToTop />
                    <Header
                        objSelectedCategory={objSelectedCategory}
                        fOnSelectCategory={fSetObjSelectedCategory}
                    />
                    <Routes>
                        <Route
                            path="/"
                            element={
                                <Home
                                    objSelectedCategory={objSelectedCategory}
                                    fOnSelectCategory={fSetObjSelectedCategory}
                                />
                            }
                        />
                        <Route path="/about" element={<About />} />
                        <Route path="/mentions-legales" element={<MentionsLegales />} />
                        <Route path="/cgv" element={<Cgv />} />
                        <Route path="/confidentialite" element={<Confidentialite />} />
                        <Route path="/cookies" element={<Cookies />} />
                        <Route path="/panier" element={<Cart />} />
                        <Route path="/commande" element={<Checkout />} />
                        <Route path="/commande/confirmation" element={<CheckoutConfirmation />} />
                        <Route path="/commande/echec" element={<CheckoutFailure />} />
                        <Route
                            path="/mon-compte"
                            element={
                                <MemberRoute>
                                    <MonCompte />
                                </MemberRoute>
                            }
                        />
                    </Routes>
                    <Footer fOnOpenCookieSettings={() => fSetBlCookieSettingsOpen(true)} />
                    <CookieBanner
                        blForceOpen={blCookieSettingsOpen}
                        fOnClose={() => fSetBlCookieSettingsOpen(false)}
                    />
                </BrowserRouter>
            </AuthProvider>
        </CartProvider>
    );
};

export default App;