import { expect, it } from "vitest";
import { parseAppLink } from "../../mobile/src/links";
import { allPages } from "../../shared/sharing";
import { createApiClient } from "@untangph/api-client";

const id = "01KAXQ6PH4B7MYFWKXJPT6KEK4";
it("handles cold and warm native links and the existing web debt URLs", () => {
    expect(parseAppLink(`untangph://utang/linked-${id}`)).toEqual({
        type: "debt",
        id: `linked-${id}`,
    });
    expect(
        parseAppLink(`https://app.example.test/utang/linked-${id}?source=push`),
    ).toEqual({ type: "debt", id: `linked-${id}` });
    expect(parseAppLink(`untangph://invitations/${"a".repeat(64)}`)).toEqual({
        type: "invitation",
        token: "a".repeat(64),
    });
    expect(
        parseAppLink(
            "untangph://reset-password?email=ana%40example.test&token=secret",
        ),
    ).toEqual({ type: "reset", email: "ana@example.test", token: "secret" });
});
it("ignores malformed or unsupported link destinations", () => {
    for (const value of [
        "not-a-url",
        `javascript:/utang/linked-${id}`,
        `file:///utang/linked-${id}`,
        "untangph://utang/no-id",
        "untangph://invitations/no-token",
        "untangph://reset-password?email=invalid&token=secret",
    ])
        expect(parseAppLink(value)).toBeNull();
});
it("uses only opaque cursors from pagination links, including relative links, without forwarding auth to another host", async () => {
    const paths: string[] = [];
    const api = createApiClient({
        baseUrl: "https://api.example.test/v1",
        getToken: () => "secret",
        fetch: async (input) => {
            paths.push(String(input));
            return paths.length === 1
                ? Response.json([1], {
                      headers: {
                          Link: '<https://untrusted.example/debts?cursor=opaque%2Fvalue>; rel="next"',
                      },
                  })
                : paths.length === 2
                  ? Response.json([2], {
                        headers: { Link: '</debts?cursor=last>; rel="next"' },
                    })
                  : Response.json([3]);
        },
    });
    expect(await allPages<number>(api, "/debts")).toEqual([1, 2, 3]);
    expect(paths).toEqual([
        "https://api.example.test/v1/debts?per_page=100",
        "https://api.example.test/v1/debts?per_page=100&cursor=opaque%2Fvalue",
        "https://api.example.test/v1/debts?per_page=100&cursor=last",
    ]);
});
