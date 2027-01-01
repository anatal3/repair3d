import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function Document({ text }: { text: string }) {
  return (
    <article className="doc">
      <Markdown remarkPlugins={[remarkGfm]} components={{ table: ({ children }) => <div className="table-scroll"><table>{children}</table></div> }}>
        {text}
      </Markdown>
    </article>
  );
}
