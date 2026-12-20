import {it,expect} from "vitest";
import {namedPortrait} from "./portrait-bio";
it("checks portrait attribution and rejects namesakes and company logos",()=>{
  const pick=(html:string)=>namedPortrait(html,"https://example.org/bio","Taylor Example","Sample Group","linkedin.com/in/taylor-example");
  const tag='<img alt="Taylor Example" src="/taylor.jpg">';
  expect(pick("Taylor Example, Sample Group "+tag)).toBe("https://example.org/taylor.jpg");
  expect(pick("Taylor Example, Other Firm "+tag)).toBeNull();
  expect(pick("Taylor Example, Sample Group "+tag.replace("Taylor Example","Another Person"))).toBeNull();
  expect(pick("Taylor Example, Sample Group "+tag.replace("taylor.jpg","logo.png"))).toBeNull();
});