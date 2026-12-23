import { describe, expect, it } from "vitest";
import { formatCLikeCode } from "@/lib/coding/format";

describe("formatCLikeCode", () => {
  it("expands minified single-line Java function into structured indented lines", () => {
    const oneLine =
      "public static int[] solve(int n, long target, long[] nums) { Map<Long, Integer> seen = new HashMap<>(); for (int i = 0; i < n; i++) { long need = target - nums[i]; if (seen.containsKey(need)) { int a = seen.get(need); return a < i ? new int[]{a, i} : new int[]{i, a}; } seen.put(nums[i], i); } return new int[]{-1, -1}; }";

    const formatted = formatCLikeCode(oneLine);
    const lines = formatted.split("\n");

    expect(lines.length).toBeGreaterThanOrEqual(8);
    expect(lines[0]).toBe("public static int[] solve(int n, long target, long[] nums) {");
    expect(formatted).toContain("for (int i = 0; i < n; i++) {");
    expect(formatted).toContain("new int[]{a, i}");
    expect(formatted).toContain("new int[]{-1, -1};");
    expect(lines[lines.length - 1]).toBe("}");
  });

  it("preserves string literals containing braces and semicolons", () => {
    const src = `public static String solve() { String x = "a;b{c}d"; return x; }`;
    const formatted = formatCLikeCode(src);
    expect(formatted).toContain(`String x = "a;b{c}d";`);
    expect(formatted.split("\n").length).toBe(4);
  });

  it("keeps else on the same line as closing brace", () => {
    const src = "if (a) { return 1; } else { return 2; }";
    const formatted = formatCLikeCode(src);
    expect(formatted).toContain("} else {");
  });

  it("re-indents messy multi-line code when force is true", () => {
    const messy = [
      "public static int solve(int n) {",
      "int sum = 0;",
      "for (int i = 0; i < n; i++) {",
      "sum += i;",
      "}",
      "return sum;",
      "}",
    ].join("\n");

    const formatted = formatCLikeCode(messy, 4, true);
    expect(formatted).toBe(
      [
        "public static int solve(int n) {",
        "    int sum = 0;",
        "    for (int i = 0; i < n; i++) {",
        "        sum += i;",
        "    }",
        "    return sum;",
        "}",
      ].join("\n")
    );
  });

  it("preserves C/C++ preprocessor lines when force is true", () => {
    const src = [
      "#include <stdio.h>",
      "int main() {",
      "printf(\"hi\");",
      "return 0;",
      "}",
    ].join("\n");

    const formatted = formatCLikeCode(src, 4, true);
    expect(formatted.startsWith("#include <stdio.h>\nint main() {")).toBe(true);
    expect(formatted).toContain('    printf("hi");');
  });
});
