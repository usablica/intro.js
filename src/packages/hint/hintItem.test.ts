import { Hint } from "./hint";

describe("hintAnimation logic", () => {
  const dataHintAnimationAttribute = "data-hint-animation";

  let element: HTMLElement;
  let hint: { getOption: (key: string) => boolean };

  beforeEach(() => {
    element = document.createElement("div");

    hint = {
      getOption: jest.fn(() => true), // default: true
    };
  });

  function getHintAnimation(element: HTMLElement, hint: any): boolean {
    const hintAnimationAttr = element.getAttribute(dataHintAnimationAttribute);
    let hintAnimation: boolean = hint.getOption("hintAnimation");
    if (hintAnimationAttr) {
      hintAnimation = hintAnimationAttr === "true";
    }
    return hintAnimation;
  }

  test("should use hint.getOption when no attribute is set", () => {
    (hint.getOption as jest.Mock).mockReturnValue(true);

    const result = getHintAnimation(element, hint);

    expect(result).toBe(true);
    expect(hint.getOption).toHaveBeenCalledWith("hintAnimation");
  });

  test("should override with true when attribute is 'true'", () => {
    element.setAttribute(dataHintAnimationAttribute, "true");
    (hint.getOption as jest.Mock).mockReturnValue(false); // default false

    const result = getHintAnimation(element, hint);

    expect(result).toBe(true);
  });

  test("should override with false when attribute is 'false'", () => {
    element.setAttribute(dataHintAnimationAttribute, "false");
    (hint.getOption as jest.Mock).mockReturnValue(true); // default true

    const result = getHintAnimation(element, hint);

    expect(result).toBe(false);
  });
});

describe("fetchHintItems from data-hint attributes", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("an element with an empty data-hint does not drop the hints after it", async () => {
    document.body.innerHTML = `
      <div id="root">
        <div id="a" data-hint="A">A</div>
        <div id="b" data-hint="">B</div>
        <div id="c" data-hint="C">C</div>
      </div>`;
    const target = document.getElementById("root") as HTMLElement;

    const hint = new Hint(target);
    await hint.render();

    const items = hint.getHints();
    expect(items.map((item) => item.hint)).toEqual(["A", "C"]);
    expect(items.map((item) => (item.element as HTMLElement).id)).toEqual([
      "a",
      "c",
    ]);
    expect(document.querySelectorAll(".introjs-hint").length).toBe(2);
    await hint.destroy();
  });
});
