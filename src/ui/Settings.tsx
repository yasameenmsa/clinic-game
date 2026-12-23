interface SettingsProps {
  sound: boolean;
  onToggleSound: () => void;
  onRestart: () => void;
  onClose: () => void;
}

export default function Settings({ sound, onToggleSound, onRestart, onClose }: SettingsProps) {
  return (
    <div className="overlay" role="dialog" aria-label="الإعدادات">
      <div className="card overlay__card">
        <h2 className="section-title">الإعدادات</h2>

        <div className="setting-row">
          <span>الصوت</span>
          <button
            type="button"
            className="btn btn--secondary btn--small"
            aria-pressed={sound}
            onClick={onToggleSound}
          >
            {sound ? 'مفعّل' : 'صامت'}
          </button>
        </div>

        <button type="button" className="btn btn--secondary" onClick={onRestart}>
          إعادة المستوى
        </button>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          إغلاق
        </button>
      </div>
    </div>
  );
}
