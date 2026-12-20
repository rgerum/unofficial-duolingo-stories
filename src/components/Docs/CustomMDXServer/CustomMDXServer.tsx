import React from "react";
import process_mdx from "./process_mdx";
import MdxTreeRoot from "../MdxTree";

async function CustomMDXServer({ source }: { source: string }) {
  try {
    const ast = await process_mdx(source);
    return <MdxTreeRoot {...ast} in_editor={false} />;
  } catch {
    return <div>Parsing error</div>;
  }
}

export default CustomMDXServer;
