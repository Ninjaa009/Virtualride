package com.ninjaa009.vridebridge;
import static org.junit.Assert.*;import static org.robolectric.Shadows.shadowOf;
import android.app.*;import android.bluetooth.*;import android.bluetooth.le.*;import android.content.*;import android.graphics.*;import android.os.*;import android.view.*;import android.widget.*;
import java.io.*;import java.time.Duration;import java.util.*;
import org.junit.*;import org.junit.runner.RunWith;import org.robolectric.*;import org.robolectric.android.controller.ActivityController;import org.robolectric.annotation.*;import org.robolectric.shadows.*;import org.robolectric.util.ReflectionHelpers;
@RunWith(RobolectricTestRunner.class)@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class AppTest{
 static void run(int ms){ShadowLooper.idleMainLooper(ms,java.util.concurrent.TimeUnit.MILLISECONDS);}
 static void texts(View v,List<String> o){if(v.getVisibility()!=View.VISIBLE)return;if(v instanceof TextView)o.add(((TextView)v).getText().toString());if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++)texts(((ViewGroup)v).getChildAt(i),o);}
 static List<String> T(Activity a){List<String> l=new ArrayList<>();texts(a.findViewById(android.R.id.content),l);return l;}
 static TextView f(View v,String s){if(v instanceof TextView&&((TextView)v).getText().toString().equals(s)&&v.isClickable())return(TextView)v;if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++){TextView t=f(((ViewGroup)v).getChildAt(i),s);if(t!=null)return t;}return null;}
 static void tap(Activity a,String s){TextView t=f(a.findViewById(android.R.id.content),s);assertNotNull(s+" in "+T(a),t);t.performClick();run(50);}
 static void shot(Activity a,int w,int h,String n)throws Exception{View v=a.findViewById(android.R.id.content);v.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(h,View.MeasureSpec.EXACTLY));v.layout(0,0,w,h);
  Bitmap b=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);Canvas c=new Canvas(b);c.drawColor(Color.WHITE);v.draw(c);View in=((ViewGroup)((ViewGroup)v).getChildAt(0)).getChildAt(0);System.out.println("SHOT "+n+" view "+w+"x"+h+" content height "+in.getHeight());
  try(FileOutputStream o=new FileOutputStream(System.getProperty("java.io.tmpdir")+"/"+n+".png")){b.compress(Bitmap.CompressFormat.PNG,100,o);}}
 static BluetoothGattServer srv(Bridge b){return ReflectionHelpers.getField(b,"server");}
 static byte[] ride(int p,int c,int s){return new byte[]{'V',1,(byte)p,(byte)(p>>8),(byte)c,(byte)s,(byte)(s>>8)};}
 ActivityController<MainActivity> ac;MainActivity a;Bridge b;
 void open(){Application app=RuntimeEnvironment.getApplication();ReflectionHelpers.setStaticField(Bridge.class,"one",null);
  shadowOf(app).grantPermissions("android.permission.BLUETOOTH_CONNECT","android.permission.BLUETOOTH_ADVERTISE","android.permission.BLUETOOTH_SCAN","android.permission.ACCESS_FINE_LOCATION","android.permission.ACCESS_COARSE_LOCATION");
  BluetoothAdapter ad=((BluetoothManager)app.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();shadowOf(ad).setEnabled(true);shadowOf(ad).setState(BluetoothAdapter.STATE_ON);
  ac=Robolectric.buildActivity(MainActivity.class);a=ac.setup().get();b=Bridge.get(a);run(300);}
 @Test @Config(sdk=33,qualifiers="th-w600dp-h800dp-port-hdpi") public void appSource()throws Exception{
  open();System.out.println("1 "+T(a)+" problem="+b.problem+" adv="+b.advertising);
  assertTrue(b.on);BluetoothGattServer s=srv(b);assertNotNull(s);
  BluetoothGattServerCallback cb=ReflectionHelpers.getField(b,"serverCb");
  run(7000);System.out.println("1b services queued left "+((Collection<?>)ReflectionHelpers.getField(b,"toAdd")).size()+" adv="+b.advertising+" problem="+b.problem);
  shot(a,900,1200,"a_wait");
  BluetoothGattCharacteristic cpm=ReflectionHelpers.getField(b,"cpm"),stat=ReflectionHelpers.getField(b,"stat");
  BluetoothDevice ipad=ShadowBluetoothDevice.newInstance("AA:00:00:00:00:01"),watch=ShadowBluetoothDevice.newInstance("AA:00:00:00:00:02");
  cb.onConnectionStateChange(ipad,0,2);cb.onConnectionStateChange(watch,0,2);
  ShadowBluetoothLeAdvertiser sa=shadowOf((BluetoothLeAdvertiser)ReflectionHelpers.getField(b,"adv"));Object one=ReflectionHelpers.getField(b,"steady");
  run(3000);for(int i=0;i<5;i++){cb.onConnectionStateChange(watch,0,0);run(2000);cb.onConnectionStateChange(watch,0,2);run(2000);}
  System.out.println("1c advertisements after 6 connections: set "+sa.getAdvertisingSetRequestCount()+" old "+sa.getAdvertisementRequestCount()+" steady="+(one!=null));
  assertEquals(1,sa.getAdvertisingSetRequestCount()+sa.getAdvertisementRequestCount());assertNotNull(one);assertSame(one,ReflectionHelpers.getField(b,"steady"));
  BluetoothGattCharacteristic rc=new BluetoothGattCharacteristic(Bridge.RIDE,8,16);
  tap(a,"ค่าทดสอบ");run(1200);System.out.println("2 test "+T(a));assertTrue(b.testing);
  cb.onCharacteristicWriteRequest(ipad,1,rc,false,false,0,ride(231,88,3140));run(1200);assertFalse(b.testing);
  cb.onDescriptorWriteRequest(watch,2,cpm.getDescriptor(Bridge.CCCD),false,true,0,new byte[]{1,0});run(1200);
  cb.onCharacteristicWriteRequest(ipad,1,rc,false,false,0,ride(231,88,3140));run(1100);
  System.out.println("3 live "+T(a));assertEquals(231,b.power);assertEquals(1,b.watchers());assertTrue(T(a).contains("ต่ออยู่ 1 เครื่อง"));
  assertEquals(1,stat.getValue()[0]);shot(a,900,1200,"a_live");
  cb.onCharacteristicWriteRequest(ipad,1,rc,false,false,0,new byte[]{1,2});cb.onCharacteristicWriteRequest(ipad,1,rc,false,false,0,null);
  run(6000);System.out.println("4 app silent "+T(a));assertEquals(0,b.power);assertFalse(b.live);
  cb.onConnectionStateChange(watch,0,0);run(1500);assertEquals(0,b.watchers());
  tap(a,"หยุดส่ง");System.out.println("5 stop "+T(a));assertFalse(b.on);assertNull(srv(b));tap(a,"เริ่มส่ง");assertTrue(b.on);
  Intent off=new Intent(BluetoothAdapter.ACTION_STATE_CHANGED).putExtra(BluetoothAdapter.EXTRA_STATE,BluetoothAdapter.STATE_OFF);a.sendBroadcast(off);run(100);System.out.println("6 bt off "+b.problem+" "+srv(b));
  a.sendBroadcast(new Intent(BluetoothAdapter.ACTION_STATE_CHANGED).putExtra(BluetoothAdapter.EXTRA_STATE,BluetoothAdapter.STATE_ON));run(100);assertNotNull(srv(b));
  KeepService k=Robolectric.setupService(KeepService.class);k.onStartCommand(new Intent(),0,1);k.onTaskRemoved(null);assertFalse(b.on);k.onDestroy();ac.pause().stop().destroy();}
 @Test @Config(sdk=33,qualifiers="th-w800dp-h560dp-land-hdpi") public void trainerSource()throws Exception{
  open();tap(a,"Power meter");System.out.println("T1 "+T(a));Dialog d=ShadowDialog.getLatestDialog();assertTrue(d.isShowing());
  BluetoothDevice kick=ShadowBluetoothDevice.newInstance("AA:00:00:00:00:09");
  ScanCallback sc=ReflectionHelpers.getField(b,"scanCb");sc.onScanResult(1,new ScanResult(kick,null,-50,0));run(100);
  {ScanRecord rec=ReflectionHelpers.callStaticMethod(ScanRecord.class,"parseFromBytes",ReflectionHelpers.ClassParameter.from(byte[].class,new byte[]{5,9,'P','M','4','2'}));
   for(int i=1;i<5;i++)sc.onScanResult(1,new ScanResult(ShadowBluetoothDevice.newInstance("BB:00:00:00:00:0"+i),rec,-50,0));run(100);}ListView lv=((AlertDialog)d).getListView();assertEquals("one line per name",2,lv.getAdapter().getCount());System.out.println("T2 list "+lv.getAdapter().getCount()+" "+lv.getAdapter().getItem(0));
  shadowOf(lv).performItemClick(0);run(200);System.out.println("T3 "+T(a)+" scanning="+(ReflectionHelpers.getField(b,"scanCb")!=null)+" dialog="+d.isShowing());
  BluetoothGatt g=ReflectionHelpers.getField(b,"gatt");BluetoothGattCallback gc=ReflectionHelpers.getField(b,"gattCb");
  BluetoothGattService sv=new BluetoothGattService(Bridge.FTMS,0);BluetoothGattCharacteristic ibd=new BluetoothGattCharacteristic(Bridge.IBD,16,1);ibd.addDescriptor(new BluetoothGattDescriptor(Bridge.CCCD,17));sv.addCharacteristic(ibd);shadowOf(g).addDiscoverableService(sv);
  gc.onConnectionStateChange(g,0,2);run(500);gc.onServicesDiscovered(g,0);run(50);
  BluetoothGatt g2=ReflectionHelpers.getField(b,"gatt");if(g2!=g)System.out.println("T3b gatt replaced (write refused by the simulator)");
  gc.onDescriptorWrite(g2==null?g:g2,ibd.getDescriptor(Bridge.CCCD),0);run(50);
  for(int i=0;i<4;i++){ibd.setValue(new byte[]{0x44,0,(byte)0x7a,0x0d,(byte)178,0,(byte)212,0});gc.onCharacteristicChanged(g2==null?g:g2,ibd);run(500);}
  System.out.println("T4 "+T(a)+" state="+b.trainerState);assertEquals(212,b.power);assertEquals(89,Math.round(b.cad));assertTrue("speed from power, not the trainer's 34.5: "+b.kmh,b.kmh>3&&b.kmh<15);shot(a,1200,840,"b_land");
  gc.onConnectionStateChange(ReflectionHelpers.getField(b,"gatt"),8,0);run(200);System.out.println("T5 lost "+T(a));assertEquals(Bridge.T_WAIT,b.trainerState);
  run(5000);assertEquals(0,b.power);assertNotNull(ReflectionHelpers.getField(b,"gatt"));
  tap(a,"iPad ส่งมา");assertEquals(Bridge.T_NONE,b.trainerState);assertNull(ReflectionHelpers.getField(b,"gatt"));}
 static List<EditText> edits(View v,List<EditText> o){if(v instanceof EditText)o.add((EditText)v);else if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++)edits(((ViewGroup)v).getChildAt(i),o);return o;}
 /** A crank power meter with no speed: the watch must still get wheel turns. */
 @Test @Config(sdk=33,qualifiers="th-w600dp-h800dp-port-hdpi") public void meterSpeed()throws Exception{
  open();tap(a,"Power meter");ShadowDialog.getLatestDialog().dismiss();tap(a,"ค่าคิดความเร็ว");AlertDialog d=(AlertDialog)ShadowDialog.getLatestDialog();
  List<EditText> e=edits(d.getWindow().getDecorView(),new ArrayList<>());assertEquals(4,e.size());System.out.println("S1 "+e.get(0).getText()+" "+e.get(1).getText()+" "+e.get(2).getText()+" "+e.get(3).getText());
  e.get(0).setText("66.5");e.get(1).setText("8");e.get(2).setText("5");e.get(3).setText("0,005");d.getButton(DialogInterface.BUTTON_POSITIVE).performClick();run(50);
  assertArrayEquals(new double[]{66.5,8,.32,.005},b.speed.set,1e-6);System.out.println("S2 toast "+ShadowToast.getTextOfLatestToast());
  ReflectionHelpers.setStaticField(Bridge.class,"one",null);assertArrayEquals(new double[]{66.5,8,.32,.005},Bridge.get(a).speed.set,1e-6);ReflectionHelpers.setStaticField(Bridge.class,"one",b);
  Reading r=ReflectionHelpers.getField(b,"trainer");BluetoothGattCharacteristic cpm=ReflectionHelpers.getField(b,"cpm");byte[] m=new byte[8];m[0]=0x20;m[2]=97;int c=0,t=0;
  for(int i=0;i<90;i++){c++;t+=853;m[4]=(byte)c;m[6]=(byte)t;m[7]=(byte)(t>>8);r.meter(m.clone(),SystemClock.elapsedRealtime());run(833);}
  byte[] v=cpm.getValue();System.out.println("S3 "+b.power+" W "+b.cad+" rpm "+b.kmh+" km/h wheel "+((v[4]&255)|(v[5]&255)<<8)+" "+T(a));assertTrue(b.kmh>22&&b.kmh<28);assertTrue(((v[4]&255)|(v[5]&255)<<8)>150);
  shot(a,900,1200,"d_meter");run(12000);System.out.println("S4 stopped "+b.kmh);assertEquals(0,b.kmh,0);}
 @Test @Config(sdk=33) public void sameAsApp()throws Exception{ // numbers from core.js, made by speed.js
  BufferedReader in=new BufferedReader(new FileReader(System.getenv("SPEEDS")));String l;Speed s=null;double w=0;int n=0;
  while((l=in.readLine())!=null){String[] x=l.split(" ");if(x[0].equals("set")){s=new Speed();for(int i=0;i<4;i++)assertTrue(s.put(i,Double.parseDouble(x[i+1])));continue;}
   double k=s.step(Double.parseDouble(x[1]),80,Double.parseDouble(x[0]));w=Math.max(w,Math.abs(k-Double.parseDouble(x[2])));n++;}
  System.out.println("P "+n+" steps, largest difference "+w+" km/h");assertTrue(n>1000&&w<1e-6);}
 @Test @Config(sdk=33,qualifiers="th-w360dp-h640dp-port-xhdpi") public void small()throws Exception{open();b.problem="ชิป Bluetooth ของเครื่องนี้ส่งสัญญาณเป็น sensor ไม่ได้ · ใช้ M5Stack แทน";b.setSource(Bridge.FROM_TRAINER);a.changed();shot(a,720,1280,"c_small");}
}
