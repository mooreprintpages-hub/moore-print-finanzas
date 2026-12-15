package mx.mooreprint.testapp;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
public final class ReceiptProvider extends ContentProvider {
 @Override public boolean onCreate(){return true;}
 private File file(Uri uri) throws FileNotFoundException {String n=uri.getLastPathSegment();if(uri.getPathSegments().size()!=1||n==null||!n.matches("mp-[a-f0-9]{32}\\.(png|pdf)"))throw new FileNotFoundException();File f=new File(new File(getContext().getCacheDir(),"receipts"),n);if(!f.isFile())throw new FileNotFoundException();return f;}
 @Override public String getType(Uri uri){try{return file(uri).getName().endsWith(".pdf")?"application/pdf":"image/png";}catch(FileNotFoundException e){return null;}}
 @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{if(!"r".equals(mode))throw new FileNotFoundException();return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);}
 @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort){try{File f=file(uri);String[] cols=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;MatrixCursor c=new MatrixCursor(cols);Object[] v=new Object[cols.length];for(int i=0;i<cols.length;i++){if(OpenableColumns.DISPLAY_NAME.equals(cols[i]))v[i]="MoorePrint-"+f.getName().substring(3);else if(OpenableColumns.SIZE.equals(cols[i]))v[i]=f.length();}c.addRow(v);return c;}catch(FileNotFoundException e){return null;}}
 @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
 @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
