import { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { btnPrimaryCls, Modal } from './ui';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-brass/30 bg-brass-soft px-2.5 py-2 text-xs font-medium text-brass transition-colors hover:border-brass/60"
      >
        <Download className="h-3.5 w-3.5" />
        Instalar aplicativo
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-brass/30 bg-brass-soft px-2.5 py-2 text-xs font-medium text-brass transition-colors hover:border-brass/60"
        >
          <Download className="h-3.5 w-3.5" />
          Instalar no iPhone
        </button>

        <Modal
          open={showIOSGuide}
          title="Instalar no iPhone ou iPad"
          onClose={() => setShowIOSGuide(false)}
          maxWidth="max-w-sm"
        >
          <div className="space-y-3 text-sm leading-relaxed text-zinc-300">
            <p>1. Toque no botão <strong className="text-white">Compartilhar</strong> na barra do Safari.</p>
            <p>2. Role as opções e toque em <strong className="text-white">Adicionar à Tela de Início</strong>.</p>
            <p>3. Confirme tocando em <strong className="text-white">Adicionar</strong>.</p>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className={btnPrimaryCls}
            >
              Entendi
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-800/80 bg-[#1A140B] px-3.5 py-2 text-xs font-medium text-amber-200"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Modo offline · exibindo recursos salvos</span>
    </div>
  );
}
