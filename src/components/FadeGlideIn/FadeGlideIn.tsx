import React from "react";
import useScrollIntoView from "@/hooks/use-scroll-into-view.hook";

function FadeGlideIn({
  children,
  show = true,
  hidden,
  disableScroll,
  keepInDom = false,
}: {
  children: React.ReactNode;
  show?: boolean;
  hidden?: boolean;
  disableScroll?: boolean;
  keepInDom?: boolean;
}) {
  const ref = useScrollIntoView(show && !hidden && !disableScroll);
  if (hidden || !show) {
    if (!keepInDom) return null;
    return <div data-story-future="true">{children}</div>;
  }

  return (
    <div
      className="motion-safe:animate-in fade-in slide-in-from-bottom-[20px] duration-400 ease-out"
      ref={ref}
    >
      {children}
    </div>
  );
}

export default FadeGlideIn;
