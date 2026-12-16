import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Nettoie le DOM et le stockage du navigateur (panier, consentement) entre chaque test
afterEach(() => {
    cleanup();
    localStorage.clear();
});
