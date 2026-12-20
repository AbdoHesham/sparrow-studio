import {garmentCount,partSizes,setGarments,validGarments,type Document} from '../model';

/** Garments in the marker: one count per DXF size when parts have sizes, plus a plain count for parts without one. */
export default function GarmentCounts({doc,disabled,onChange}:{doc:Document;disabled:boolean;onChange:(doc:Document)=>void}) {
  const sizes=partSizes(doc),unsized=!sizes.length||doc.parts.some(part=>!part.size);
  // Uncontrolled and keyed on the saved count, so typing never commits a half-entered value; blur or Enter applies it.
  const count=(label:string,size?:string)=>{
    const saved=garmentCount(doc,size);
    return <label key={size??''}>{label}<input key={saved} type="number" min="1" max="500" step="1" defaultValue={saved} disabled={disabled}
      aria-describedby="garments-description" onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}} onBlur={e=>{
        const n=e.currentTarget.valueAsNumber;
        if(validGarments(n)&&n!==saved)onChange(setGarments(doc,n,size));else e.currentTarget.value=String(saved);
      }}/></label>;
  };
  return <>
    {unsized&&count(sizes.length?'Garments (parts without size)':'Garments in marker')}
    {sizes.length>0&&<div className="size-counts" role="group" aria-label="Garments per size">
      <small>Garments per size</small>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'4px 8px'}}>{sizes.map(size=>count(size,size))}</div>
    </div>}
    <small id="garments-description">{sizes.length
      ? 'Sizes come from the DXF pieces. Set quantities for one garment of each size; each count scales its own pieces and the total divides the yardage.'
      : 'Set part quantities for one garment first. Changing this scales every quantity and divides the yardage.'}</small>
  </>;
}
