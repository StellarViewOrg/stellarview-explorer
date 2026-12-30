import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ prefetch: [] as unknown[] }));

vi.mock("next/navigation", () => ({ useParams: () => ({ network: "testnet" }) }));
vi.mock("next-intl/navigation", () => ({
  createNavigation: () => ({
    Link: ({ prefetch, ...props }: Record<string, unknown>) => {
      seen.prefetch.push(prefetch);
      return <a {...props} />;
    },
  }),
}));

import { Link } from "./navigation";

describe("Link", () => {
  beforeEach(() => {
    seen.prefetch = [];
  });

  it("does not prefetch until somebody points at it", () => {
    render(<Link href="/tx/abc">tx</Link>);
    const link = screen.getByText("tx");
    expect(link.getAttribute("href")).toBe("/testnet/tx/abc");
    expect(seen.prefetch).toEqual([false]);

    fireEvent.mouseEnter(link);
    expect(seen.prefetch.at(-1)).toBeUndefined();
  });

  it("prefetches on focus and still calls the handler of the caller", () => {
    const onFocus = vi.fn();
    render(
      <Link href="/assets" onFocus={onFocus}>
        assets
      </Link>
    );
    fireEvent.focus(screen.getByText("assets"));
    expect(seen.prefetch.at(-1)).toBeUndefined();
    expect(onFocus).toHaveBeenCalledOnce();
  });
});
