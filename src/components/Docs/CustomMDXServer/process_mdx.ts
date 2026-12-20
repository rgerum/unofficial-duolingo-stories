import { compile } from "@mdx-js/mdx";
import type { Root, Nodes } from "hast";
import remarkGfm from "remark-gfm";

function removePositions(node: Nodes) {
  delete node.position;
  if ("children" in node) node.children.forEach(removePositions);
}

export default async function process_mdx(source: string) {
  let ast: Root | undefined;
  await compile(source, {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [
      () => (tree: Root) => {
        // The MDX compiler continues transforming the tree after this step.
        ast = structuredClone(tree);
        removePositions(ast);
        ast.children = ast.children.filter(
          (node) => node.type !== "text" || node.value !== "\n",
        );
      },
    ],
  });
  if (!ast) throw new Error("Missing MDX syntax tree");
  return ast;
}
