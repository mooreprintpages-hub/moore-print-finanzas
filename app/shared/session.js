import {login,logout,initialize} from "../data/client.js";
export async function setupSession(onLogin,onLogout){
 const form=document.getElementById("login"), status=document.getElementById("status"), exit=document.getElementById("logout");
 const show=message=>status.textContent=message;
 try{await initialize();form.hidden=false;show("Entorno de pruebas disponible.");}catch(e){show(e.message);return;}
 form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button");button.disabled=true;try{const data=new FormData(form);const id=await login(String(data.get("email")),String(data.get("password")));form.reset();await onLogin(id);form.hidden=true;exit.hidden=false;show("Sesión iniciada.");}catch(e){try{await logout();}catch{}onLogout();show(e.message);}finally{form.elements.password.value="";button.disabled=false;}});
 exit.addEventListener("click",async()=>{try{await logout();}catch{}finally{onLogout();form.hidden=false;exit.hidden=true;show("Sesión cerrada.");}});
}
