/** Зовнішнє джерело; відкривається в новій вкладці. */
export function ExternalLink({ url, children }: { url: string; children: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover"
    >
      {children}
      <span className="sr-only"> (відкриється в новій вкладці)</span>
    </a>
  );
}
