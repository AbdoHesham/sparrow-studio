import {expect,test,vi} from 'vitest';
import {example,garmentTotal,newPartId,partSizes,perGarment,setGarments,sortSizes} from '../src/model';
import {normalizeDocument} from '../src/geometry/normalize';

test('garments scale quantities and divide yardage',()=>{
  const doc=example(); doc.parts[0].quantity=2; doc.parts[1].quantity=0;
  const five=setGarments(doc,5);
  expect(five.parts.map(p=>p.quantity)).toEqual([10,0,15,15]);
  expect(setGarments(five,1).parts.map(p=>p.quantity)).toEqual([2,0,3,3]);
  const y=perGarment(9144,5); expect(y.m).toBeCloseTo(1.8288,9); expect(y.yd).toBeCloseTo(2,9);
  expect(()=>normalizeDocument({...doc,settings:{...doc.settings,garments:0}})).toThrow(/Garments/);
});

test('part IDs and examples work without secure-context crypto APIs',()=>{
  const getRandomValues=crypto.getRandomValues.bind(crypto);
  vi.stubGlobal('crypto',{getRandomValues});
  try {
    const ids=[newPartId(),...example().parts.map(part=>part.id)];
    expect(new Set(ids).size).toBe(ids.length);
    for(const id of ids)expect(id).toMatch(/^[0-9a-f]{32}$/);
  } finally {vi.unstubAllGlobals();}
});

test('per-size garment counts scale only their size and sum for yardage',()=>{
  const doc=example(); doc.parts[0].size='S'; doc.parts[1].size='M'; doc.parts[2].size='M';
  const next=setGarments(setGarments(doc,2,'S'),3,'M');
  expect(next.parts.map(p=>p.quantity)).toEqual([6,9,9,3]);
  expect(partSizes(next)).toEqual(['S','M']); expect(garmentTotal(next)).toBe(5);
  expect(sortSizes(['XL','38','M','S','36','Tall'])).toEqual(['S','M','XL','36','38','Tall']);
  expect(garmentTotal(example())).toBe(1);
});
