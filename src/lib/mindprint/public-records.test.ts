import {test,expect} from "vitest"
import {records,socialRows} from "./public-records"
const post={author:{did:"did:plc:abc",handle:"test.bsky.social"},uri:"at://did:plc:abc/app.bsky.feed.post/123",record:{text:"Alex Doe wrote about playing baseball",reply:{},embed:{images:[{alt:"Pitching practice"}]}}}
const mock=(data:unknown)=>async()=>Response.json(data)
test("filters reposts and similar names, preserves captions and replies",()=>{
  expect(socialRows([post],"did:plc:other","")).toHaveLength(0)
  expect(socialRows([post],"","Alex Do")).toHaveLength(0)
  expect(socialRows([post],"","Alex Doe")[0]).toMatchObject({context:true,caption:"Pitching practice"})
  expect(socialRows([post],post.author.did,"")[0].label).toContain("reply")
})
test("keeps exact accounts and advances comment pages",async()=>{
  const hit={objectID:"123",author:"alex",created_at:"2024-01-02",comment_text:"<p>My post</p>"}
  const result=await records("Hacker News","alex","",mock({hits:[hit,{...hit,author:"alex2"}],nbPages:2}))
  expect(result.next).toBe("1")
  expect(result.rows.map(r=>r.text)).toEqual(["My post"])
})
test("separates publication candidates from direct evidence",async()=>{
  const item={DOI:"10.1234/example",author:[{given:"Alex",family:"Doe"}],title:["College research"]}
  const data=mock({message:{items:[item]}})
  expect((await records("Publications","Alex Doe","",data)).rows[0].context).toBe(true)
  expect((await records("Publications","Alan Doe","",data)).rows).toHaveLength(0)
})