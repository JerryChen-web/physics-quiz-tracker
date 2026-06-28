import { useEffect, useState, type ReactNode } from 'react';

interface ImageModalProps {
  src: string;
  alt: string;
  title?: string;
  onClose: () => void;
  children?: ReactNode;
}

export default function ImageModal({ src, alt, title, onClose, children }: ImageModalProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title ?? alt} onClick={onClose}>
      <section className="image-modal-panel" onClick={(event) => event.stopPropagation()}>
        <div className="preview-modal-header">
          <div>
            <strong>{title ?? '題目圖片'}</strong>
            <span>{alt}</span>
          </div>
          <button className="modal-close inline" type="button" onClick={onClose}>
            關閉
          </button>
        </div>
        {failed ? (
          <div className="image-fallback modal-image-fallback">
            <strong>圖片載入失敗</strong>
            <span>{src}</span>
          </div>
        ) : (
          <img className="zoomed-image" src={src} alt={alt} onError={() => setFailed(true)} />
        )}
        {children}
      </section>
    </div>
  );
}
