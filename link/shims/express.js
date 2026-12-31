const express=()=>({use(){}});express.json=()=>Object.assign(()=>{},{skip:true});express.raw=express.json;export default express;
