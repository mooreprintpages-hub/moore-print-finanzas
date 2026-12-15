package mx.mooreprint.testapp;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.File;
import java.io.FileOutputStream;
import java.util.UUID;
import org.json.JSONObject;
final class ReceiptShare {
 private final Activity activity;private WebMessagePort port;
 ReceiptShare(Activity a){activity=a;}
 void close(){if(port!=null){port.close();port=null;}}
 void connect(WebView web,String origin){close();WebMessagePort[] pair=web.createWebMessageChannel();port=pair[0];port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){@Override public void onMessage(WebMessagePort source,WebMessage message){handle(source,message.getData());}});web.postWebMessage(new WebMessage("mooreprint-receipt-share-v1",new WebMessagePort[]{pair[1]}),Uri.parse(origin));}
 private void handle(WebMessagePort source,String payload){if(source!=port)return;int id=0;boolean ok=false;Bitmap image=null;File dest=null;try{
  if(payload==null||payload.length()>3100000)throw new IllegalArgumentException();
  JSONObject data=new JSONObject(payload);id=data.getInt("id");String format=data.getString("format");if(!"png".equals(format)&&!"pdf".equals(format))throw new IllegalArgumentException();
  byte[] bytes=Base64.decode(data.getString("png"),Base64.DEFAULT);if(bytes.length<8||bytes.length>2200000||bytes[0]!=(byte)137||bytes[1]!=80||bytes[2]!=78||bytes[3]!=71)throw new IllegalArgumentException();
  BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,bounds);if(bounds.outWidth!=1080||bounds.outHeight<600||bounds.outHeight>6000)throw new IllegalArgumentException();
  image=BitmapFactory.decodeByteArray(bytes,0,bytes.length);if(image==null)throw new IllegalArgumentException();
  File dir=new File(activity.getCacheDir(),"receipts");if(!dir.exists()&&!dir.mkdirs())throw new IllegalStateException();File[] old=dir.listFiles();if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
  String name="mp-"+UUID.randomUUID().toString().replace("-","")+"."+format;dest=new File(dir,name);
  try(FileOutputStream out=new FileOutputStream(dest)){if("png".equals(format)){if(!image.compress(Bitmap.CompressFormat.PNG,100,out))throw new IllegalStateException();}else{PdfDocument doc=new PdfDocument();try{int w=540,h=Math.round(image.getHeight()*w/(float)image.getWidth());PdfDocument.Page page=doc.startPage(new PdfDocument.PageInfo.Builder(w,h,1).create());page.getCanvas().drawBitmap(image,null,new Rect(0,0,w,h),null);doc.finishPage(page);doc.writeTo(out);}finally{doc.close();}}}
  Uri uri=Uri.parse("content://"+activity.getPackageName()+".receipts/"+name);String mime="pdf".equals(format)?"application/pdf":"image/png";Intent share=new Intent(Intent.ACTION_SEND);share.setType(mime);share.putExtra(Intent.EXTRA_STREAM,uri);share.setClipData(ClipData.newRawUri("Moore Print",uri));share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);activity.startActivity(Intent.createChooser(share,"Compartir comprobante"));ok=true;
 }catch(Exception ex){if(dest!=null)dest.delete();}finally{if(image!=null)image.recycle();try{source.postMessage(new WebMessage(new JSONObject().put("id",id).put("ok",ok).toString()));}catch(Exception ignored){}}}
}
