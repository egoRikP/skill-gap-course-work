/** Смуга прогресу; значення завжди поруч текстом. */
export function ProgressBar({ share }: { share: number }) {
  return (
    <div aria-hidden="true" className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
    </div>
  );
}
