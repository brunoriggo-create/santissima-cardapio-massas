import {getStore} from '@netlify/blobs';
import {createApp} from '../../lib/cardapio.mjs';
export default async function handler(request){
 const store=getStore({name:'santissima-cardapio-v1',consistency:'strong'});
 const seed=async()=>{try{const r=await fetch(new URL('/pratos.json',request.url));return r.ok?await r.json():null}catch{return null}};
 return createApp({store,env:process.env,seed}).handle(request);
}
