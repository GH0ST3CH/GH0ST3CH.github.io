import React from 'react';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { RepairPage } from './pages/RepairPage';
import { TermsOfUsePage } from './pages/TermsOfUsePage';
import { WebFlasherPage } from './pages/WebFlasherPage';
import { RouterProvider, useRouter } from './router/Router';

const PageSwitch: React.FC = () => {
  const { path } = useRouter();

  switch (path) {
    case '/flasher':
      return <WebFlasherPage />;
    case '/repair':
      return <RepairPage />;
    case '/privacy':
      return <PrivacyPolicyPage />;
    case '/terms':
      return <TermsOfUsePage />;
    case '/':
    default:
      return <HomePage />;
  }
};

export const App: React.FC = () => {
  return (
    <RouterProvider>
      <div className="app-shell">
        <Navbar />
        <main>
          <PageSwitch />
        </main>
        <Footer />
      </div>
    </RouterProvider>
  );
};

export default App;
