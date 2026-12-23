export interface Floater {
  id: number;
  text: string;
}

interface FeedbackLayerProps {
  toast: string | null;
  floaters: Floater[];
}

export default function FeedbackLayer({ toast, floaters }: FeedbackLayerProps) {
  return (
    <>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <div className="floaters" aria-hidden="true">
        {floaters.map((floater) => (
          <span key={floater.id} className="floater">
            {floater.text}
          </span>
        ))}
      </div>
    </>
  );
}
