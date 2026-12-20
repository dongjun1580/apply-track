import { test } from "node:test";
import assert from "node:assert/strict";
import { isApplication, isApplicationSummary, isApplicationPage, deadlineDate } from "../src/lib/application-response.ts";

const item = {id:"12345678-1234-1234-1234-123456789012",companyName:"Example",postingTitle:"Engineer",sourceUrl:null,jobDescription:null,qualifications:null,memo:null,deadline:{kind:"UNKNOWN"},submissionStatus:"PREPARING"};

test("accepts a body-free list summary without treating it as full detail", () => {
  const summary = { id: item.id, companyName: item.companyName, postingTitle: item.postingTitle,
    deadline: item.deadline, submissionStatus: item.submissionStatus };
  assert.equal(isApplicationSummary(summary), true);
  assert.equal(isApplicationPage({ items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isApplication(summary), false);
  assert.equal(isApplication(item), true);
});
test("rejects unknown status and invalid calendar dates before formatting",()=>{
  assert.equal(isApplication(item),true);
  assert.equal(isApplication({...item,submissionStatus:"OTHER"}),false);
  assert.equal(isApplication({...item,deadline:{kind:"DATE",date:"2027-02-30"}}),false);
  assert.equal(isApplication({...item,deadline:{kind:"DATE_TIME",closesAt:"bad"}}),false);
});
test("validates pages and converts precise deadlines to Seoul dates",()=>{
  assert.equal(isApplicationPage({items:[item],page:0,size:20,totalElements:1,totalPages:1}),true);
  assert.equal(isApplicationPage({items:[item],page:0,size:20,totalElements:1,totalPages:-1}),false);
  assert.equal(deadlineDate({kind:"DATE_TIME",closesAt:"2027-01-01T18:00:00Z"}),"2027-01-02");
});
