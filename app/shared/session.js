import {environment} from "../config/environment.js";
import {login,logout,initialize,restoreSession} from "../data/client.js";import {setupTheme} from "./navigation.js";
export async function setupSession(onLogin,onLogout){
 setupTheme();const form=document.getElementById("login"),status=document.getElementById("status"),exit=document.getElementById("logout"),show=m=>status.textContent=m;
 function signed(){form.hidden=true;exit.hidden=false;show("Sesión iniciada.");}
 function unsigned(){onLogout();form.hidden=false;exit.hidden=true;}
 try{await initialize();const id=await restoreSession();if(id){try{await onLogin(id);signed();}catch(e){try{await logout();}catch{}unsigned();show(e.message);}}else{form.hidden=false;show(environment.name==="test"?"Entorno de pruebas disponible.":"Entra a tu negocio.");}}catch(e){show(e.message);return;}
 form.addEventListener("submit",async e=>{e.preventDefault();const button=form.querySelector("button");button.disabled=true;try{const d=new FormData(form);const id=await login(String(d.get("email")),String(d.get("password")));form.reset();await onLogin(id);signed();}catch(e){try{await logout();}catch{}unsigned();show(e.message);}finally{form.elements.password.value="";button.disabled=false;}});
 exit.addEventListener("click",async()=>{exit.disabled=true;let message="Sesión cerrada.";try{await logout();}catch{message="Sesión local cerrada; no se confirmó el cierre remoto.";}finally{unsigned();exit.disabled=false;show(message);}});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
}
