import { Fragment } from 'react';

/** Текст питань: звичайний текст, `код` у рядку та блоки ```код```. HTML не інтерпретується. */
export function CodeText({ children }: { children: string }) {
  return children.split(/```\w*\n([\s\S]*?)\n?```/).map((part, index) =>
    index % 2 === 1 ? (
      <pre
        key={index}
        tabIndex={0}
        className="my-3 overflow-x-auto rounded-control border border-line bg-canvas p-3 text-sm font-normal"
      >
        <code>{part}</code>
      </pre>
    ) : (
      <Fragment key={index}>{part.trim() && <InlineCode text={part.trim()} />}</Fragment>
    ),
  );
}

/** Рядок із `кодом`. */
export function InlineCode({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-line">
      {text.split(/`([^`]+)`/).map((part, index) =>
        index % 2 === 1 ? (
          <code key={index} className="rounded bg-track px-1 py-0.5 text-[0.93em] wrap-anywhere">
            {part}
          </code>
        ) : (
          part
        ),
      )}
    </span>
  );
}
