import { CodeText, InlineCode } from './CodeText';

/**
 * Текст статті: абзаци, заголовки ##, списки «- » і «1. », код. HTML не інтерпретується.
 * Блоки розділяє порожній рядок; усередині ```коду``` порожні рядки зберігаються.
 */
export function ArticleText({ children }: { children: string }) {
  const blocks = children
    .split(/(```\w*\n[\s\S]*?\n?```)/)
    .flatMap((part, index) => (index % 2 === 1 ? [part] : part.trim().split(/\n\s*\n/)))
    .filter(Boolean);
  return (
    <div className="grid min-w-0 gap-3 wrap-anywhere">
      {blocks.map((block, index) => (
        <Block key={index} text={block} />
      ))}
    </div>
  );
}

function Block({ text }: { text: string }) {
  if (text.startsWith('```')) {
    return (
      <div className="min-w-0">
        <CodeText>{text}</CodeText>
      </div>
    );
  }
  if (text.startsWith('## ')) {
    return (
      <h3 className="mt-3 text-base font-bold tracking-tight">
        <InlineCode text={text.slice(3)} />
      </h3>
    );
  }
  const lines = text.split('\n');
  if (lines.every((line) => line.startsWith('- '))) {
    return (
      <ul className="grid list-disc gap-1.5 pl-5">
        {lines.map((line) => (
          <li key={line}>
            <InlineCode text={line.slice(2)} />
          </li>
        ))}
      </ul>
    );
  }
  if (lines.every((line) => /^\d+\. /.test(line))) {
    return (
      <ol className="grid list-decimal gap-1.5 pl-5">
        {lines.map((line) => (
          <li key={line}>
            <InlineCode text={line.replace(/^\d+\. /, '')} />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <p>
      <InlineCode text={text} />
    </p>
  );
}
