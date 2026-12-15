package mx.mooreprint.testapp;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
final class BackupFiles {
 static final int SAVE=7120,READ=7121,MAX=4*1024*1024,CHUNK=32768;
 private final Activity activity;private WebMessagePort port;private int id;private StringBuilder buffer;private boolean choosing;
 BackupFiles(Activity a){activity=a;}
 void close(){if(port!=null)port.close();port=null;buffer=null;choosing=false;id=0;}
 void connect(WebView web,String origin){close();WebMessagePort[] pair=web.createWebMessageChannel();port=pair[0];port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){@Override public void onMessage(WebMessagePort p,WebMessage m){handle(p,m.getData());}});web.postWebMessage(new WebMessage("mooreprint-backup-v1",new WebMessagePort[]{pair[1]}),Uri.parse(origin));}
 private void post(WebMessagePort p,int n,String type,boolean ok,String data){try{JSONObject out=new JSONObject().put("id",n).put("type",type).put("ok",ok);out.put("chunk".equals(type)?"data":"message",data);p.postMessage(new WebMessage(out.toString()));}catch(Exception ignored){}}
 private void done(boolean ok,String message){if(port!=null)post(port,id,"done",ok,message);buffer=null;choosing=false;id=0;}
 private void handle(WebMessagePort p,String raw){if(p!=port||raw==null||raw.length()>200000)return;try{JSONObject m=new JSONObject(raw);int n=m.getInt("id");String type=m.getString("type");if(n<=0)return;
 if("begin".equals(type)||"read".equals(type)){if(choosing){post(p,n,"done",false,"Hay un archivo en proceso.");return;}id=n;buffer=null;if("begin".equals(type)){buffer=new StringBuilder();return;}choosing=true;Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);activity.startActivityForResult(intent,READ);return;}
 if(n!=id||choosing||buffer==null)return;
 if("chunk".equals(type)){String chunk=m.getString("data");if(chunk.length()>CHUNK||buffer.length()+chunk.length()>MAX)throw new IOException("Tamaño excedido");buffer.append(chunk);return;}
 if("save".equals(type)){if(buffer.length()==0)throw new IOException();choosing=true;Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"MoorePrint-respaldo-pruebas.mpbackup.json");activity.startActivityForResult(intent,SAVE);}
 }catch(Exception e){done(false,"No se pudo preparar el archivo.");}}
 boolean result(int request,int result,Intent data){if(request!=SAVE&&request!=READ)return false;if(!choosing||port==null)return true;if(result!=Activity.RESULT_OK||data==null||data.getData()==null){done(false,"Operación cancelada.");return true;}
 final WebMessagePort p=port;final int n=id;final Uri uri=data.getData();final String content=buffer==null?null:buffer.toString();buffer=null;
 new Thread(()->{try{if(request==SAVE){if(content==null)throw new IOException();byte[] bytes=content.getBytes(StandardCharsets.UTF_8);if(bytes.length>MAX)throw new IOException();try(OutputStream out=activity.getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException();out.write(bytes);out.flush();}}
 else{ByteArrayOutputStream bytes=new ByteArrayOutputStream();try(InputStream in=activity.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] block=new byte[8192];int count;while((count=in.read(block))!=-1){if(bytes.size()+count>MAX)throw new IOException();bytes.write(block,0,count);}}final String value=new String(bytes.toByteArray(),StandardCharsets.UTF_8);activity.runOnUiThread(()->{if(port!=p||id!=n)return;for(int i=0;i<value.length();i+=CHUNK)post(p,n,"chunk",true,value.substring(i,Math.min(value.length(),i+CHUNK)));done(true,"Archivo leído.");});return;}
 activity.runOnUiThread(()->{if(port==p&&id==n)done(true,"Archivo guardado.");});
 }catch(Exception e){activity.runOnUiThread(()->{if(port==p&&id==n)done(false,"No se pudo leer o guardar el archivo (máximo 4 MiB).");});}}).start();return true;}
}
