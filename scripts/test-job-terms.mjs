import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../lib/job-terms.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {parseJobTerms,compensationLabel,workDatesLabel}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
let checks=0;
const monthly={employment_type:'Ugovor o radu',salary_min:'1000',salary_max:'1500',work_start_date:'2027-01-01',work_end_date:''};
function good(value){const result=parseJobTerms(value);assert.equal(result.error,undefined);checks++;return result.data;}
function bad(value){assert.equal(typeof parseJobTerms(value).error,'string');checks++;}
assert.equal(good(monthly).work_end_date,null);
const hourly=good({...monthly,employment_type:'Studentski ugovor',hourly_rate:'6.50'});assert.equal(hourly.salary_min,null);assert.equal(hourly.salary_period,'hourly');
good({...monthly,employment_type:'Učenički ugovor',hourly_rate:'7.25',work_end_date:'2027-01-01'});
bad({...monthly,work_start_date:''});bad({...monthly,work_start_date:'2027-99-99'});bad({...monthly,work_start_date:'2027-02-30'});bad({...monthly,work_end_date:'2026-01-01'});bad({...monthly,work_end_date:'2027-02-30'});
bad({...monthly,salary_max:'999'});bad({...monthly,salary_min:'-1'});bad({...monthly,salary_min:'1.234'});bad({...monthly,employment_type:'Studentski ugovor',hourly_rate:''});bad({...monthly,employment_type:'Učenički ugovor',hourly_rate:'Infinity'});bad({...monthly,employment_type:'Admin'});bad({...monthly,salary_min:['1']});bad({...monthly,salary_min:true});
assert.equal(compensationLabel(hourly),'6,5 €/sat');checks++;
assert.equal(compensationLabel(good({...monthly,salary_min:'0',salary_max:'0'})),'0 – 0 €/mj.');checks++;
assert.equal(workDatesLabel({work_start_date:'2027-01-01',work_end_date:null}),'Od 01.01.2027. · završetak nije određen');checks++;
console.log(`PASS: ${checks} pay/date validation and display checks.`);
