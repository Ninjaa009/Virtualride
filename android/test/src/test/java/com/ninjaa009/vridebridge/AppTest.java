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
 static List<EditText> edits(View v,List<EditText> o){if(v instanceof EditText)o.add((EditText)v);else if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++)edits(((ViewGroup)v).getChildAt(i),o);return o;}
 static final String[] P={"android.permission.BLUETOOTH_CONNECT","android.permission.BLUETOOTH_SCAN"};
 ActivityController<MainActivity> ac;MainActivity a;M5 m;BluetoothAdapter ad;
 BluetoothGattCharacteristic evt,cmd;
 <T>T g(String f){return ReflectionHelpers.getField(m,f);}
 void open(boolean allow,boolean radio){Application app=RuntimeEnvironment.getApplication();if(allow)shadowOf(app).grantPermissions(P);
  ad=((BluetoothManager)app.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();shadowOf(ad).setEnabled(radio);shadowOf(ad).setState(radio?BluetoothAdapter.STATE_ON:BluetoothAdapter.STATE_OFF);
  ac=Robolectric.buildActivity(MainActivity.class);a=ac.setup().get();m=ReflectionHelpers.getField(a,"m");run(300);}
 static ScanRecord rec(String n){byte[] b=new byte[n.length()+2];b[0]=(byte)(n.length()+1);b[1]=9;for(int i=0;i<n.length();i++)b[i+2]=(byte)n.charAt(i);return ReflectionHelpers.callStaticMethod(ScanRecord.class,"parseFromBytes",ReflectionHelpers.ClassParameter.from(byte[].class,b));}
 void see(String n,String addr){ScanCallback c=g("scanCb");c.onScanResult(1,new ScanResult(ShadowBluetoothDevice.newInstance(addr),rec(n),-50,0));run(100);}
 /** Goes through the steps that Android would report for a board that answers. */
 void joins(){see("VRide M5","AA:00:00:00:00:01");assertEquals(M5.JOIN,m.state);BluetoothGatt q=g("gatt");BluetoothGattCallback cb=g("gattCb");
  BluetoothGattService s=new BluetoothGattService(M5.SVC,0);evt=new BluetoothGattCharacteristic(M5.EVT,16,1);evt.addDescriptor(new BluetoothGattDescriptor(M5.CCCD,17));cmd=new BluetoothGattCharacteristic(M5.CMD,12,16);s.addCharacteristic(evt);s.addCharacteristic(cmd);shadowOf(q).addDiscoverableService(s);
  cb.onConnectionStateChange(q,0,2);run(500);cb.onMtuChanged(q,247,0);run(50);cb.onServicesDiscovered(q,0);run(50);
  if(g("gatt")==null){ReflectionHelpers.setField(m,"gatt",q);ReflectionHelpers.setField(m,"cmd",cmd);m.state=M5.JOIN;ReflectionHelpers.callInstanceMethod(m,"stopScan");System.out.println("  (the simulator refused the descriptor write)");}
  cb.onDescriptorWrite(q,evt.getDescriptor(M5.CCCD),0);run(50);assertEquals(M5.ON,m.state);}
 void says(String l){byte[] b=(l+"\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);BluetoothGattCallback cb=g("gattCb");for(int i=0;i<b.length;i+=20){evt.setValue(Arrays.copyOfRange(b,i,Math.min(b.length,i+20)));cb.onCharacteristicChanged(g("gatt"),evt);}run(20);}
 static String st(String src,int p,int c,double k,int w,int t,String n,int e,int ap){return "{\"v\":\"1.2\",\"s\":\""+src+"\",\"p\":"+p+",\"c\":"+c+",\"k\":"+k+",\"w\":"+w+",\"t\":"+t+",\"tn\":\""+n+"\",\"ta\":\""+(n.isEmpty()?"":"c1:22:33:44:55:77")+"\",\"e\":"+e+",\"a\":"+ap+",\"q\":[70,9,0.32,0.004],\"y\":"+(t==0?0:e==1?2:1)+",\"m\":"+MO+",\"mv\":"+MV+"}";}
 static int MO=0,MV=0;
 String sent(){run(300);String v=new String(cmd.getValue());BluetoothGattCallback cb=g("gattCb");cb.onCharacteristicWrite(g("gatt"),cmd,0);run(1500);return v;}
 @Test @Config(sdk=33,qualifiers="th-w600dp-h800dp-port-hdpi") public void dashboard()throws Exception{
  open(true,true);System.out.println("1 "+T(a));assertEquals(M5.LOOK,m.state);assertTrue(T(a).contains("--"));assertFalse(T(a).contains("เลือก Power Meter"));shot(a,900,1200,"a_look");
  see("ASSIOMA 12","AA:00:00:00:00:05");assertEquals("a power meter is not the board",M5.LOOK,m.state);
  joins();System.out.println("2 "+T(a));assertFalse(m.fresh());says("9,\"k\":3}");says(st("none",0,0,0,0,0,"",0,0));System.out.println("3 "+T(a));assertTrue(T(a).contains("ยังไม่ได้เลือก"));shot(a,900,1200,"b_none");
  tap(a,"เลือก Power Meter");AlertDialog d=(AlertDialog)ShadowDialog.getLatestDialog();assertTrue(d.isShowing());assertEquals("SCAN",sent());
  for(int i=0;i<3;i++)says("{\"d\":\"c1:22:33:44:55:77\",\"y\":1,\"n\":\""+(i>0?"ASSIOMA 12":"")+"\",\"r\":-50,\"f\":0}");says("{\"d\":\"e1:22:33:44:55:66\",\"y\":0,\"n\":\"KICKR วัด\",\"r\":-80,\"f\":1}");says("{\"scan\":0}");
  ListView lv=d.getListView();System.out.println("4 "+lv.getAdapter().getCount()+" "+lv.getAdapter().getItem(0)+" / "+shadowOf(d).getTitle());assertEquals("only power meters",1,lv.getAdapter().getCount());
  d.getButton(DialogInterface.BUTTON_POSITIVE).performClick();assertEquals("SCAN",sent());assertEquals(0,lv.getAdapter().getCount());says("{\"d\":\"c1:22:33:44:55:77\",\"y\":1,\"n\":\"ASSIOMA 12\",\"r\":-50,\"f\":0}");
  shadowOf(lv).performItemClick(0);assertEquals("USE c1:22:33:44:55:77 1 ASSIOMA 12",sent());assertFalse(d.isShowing());
  says(st("none",0,0,0,1,1,"ASSIOMA 12",0,0));System.out.println("5 "+T(a));assertFalse(m.live());
  says(st("trainer",231,88,34.1,2,2,"ASSIOMA 12",0,0));System.out.println("6 "+T(a));assertTrue(T(a).containsAll(Arrays.asList("231","88","34.1","ASSIOMA 12","ต่ออยู่ 2 เครื่อง")));shot(a,900,1200,"c_live");
  tap(a,"ค่าทดสอบ");assertEquals("TEST 1",sent());says(st("test",150,85,30,2,2,"ASSIOMA 12",0,0));assertTrue(m.testing());tap(a,"ค่าทดสอบ");assertEquals("TEST 0",sent());
  tap(a,"ค่าคิดความเร็ว");says(st("trainer",231,88,34.1,2,2,"ASSIOMA 12",0,0));d=(AlertDialog)ShadowDialog.getLatestDialog();List<EditText> e=edits(d.getWindow().getDecorView(),new ArrayList<>());System.out.println("7 "+e.get(0).getText()+" "+e.get(1).getText()+" "+e.get(2).getText()+" "+e.get(3).getText());
  e.get(0).setText("66.5");e.get(2).setText("5");e.get(3).setText("0,005");d.getButton(DialogInterface.BUTTON_POSITIVE).performClick();assertTrue(d.isShowing());System.out.println("8 "+e.get(2).getError()+" "+e.get(0).getError());e.get(2).setText("0.3");
  says(st("trainer",231,88,34.1,2,2,"ASSIOMA 12",0,0));d.getButton(DialogInterface.BUTTON_POSITIVE).performClick();assertFalse(d.isShowing());assertEquals("SET 66.5 9 0.3 0.005",sent());
  says(st("trainer",200,88,34.1,2,2,"ASSIOMA 12",0,0));tap(a,"เลือก Power Meter");d=(AlertDialog)ShadowDialog.getLatestDialog();sent();d.getButton(DialogInterface.BUTTON_NEUTRAL).performClick();assertEquals("FORGET",sent());
  // silence, then gone, then back
  says(st("trainer",200,88,34.1,2,2,"ASSIOMA 12",0,0));run(5500);System.out.println("9 silent "+T(a));assertTrue(T(a).contains("--"));assertEquals(M5.ON,m.state);run(7000);assertEquals(M5.LOOK,m.state);run(4000);joins();says(st("trainer",210,88,34.1,2,2,"KICKR",1,1));assertTrue(T(a).contains("210"));
  ((BluetoothGattCallback)g("gattCb")).onConnectionStateChange(g("gatt"),8,0);run(50);System.out.println("10 lost "+T(a));assertEquals(M5.LOOK,m.state);run(3000);assertNotNull(g("scanCb"));
  a.sendBroadcast(new Intent(BluetoothAdapter.ACTION_STATE_CHANGED).putExtra(BluetoothAdapter.EXTRA_STATE,BluetoothAdapter.STATE_OFF));run(100);assertNotNull(m.problem);a.sendBroadcast(new Intent(BluetoothAdapter.ACTION_STATE_CHANGED).putExtra(BluetoothAdapter.EXTRA_STATE,BluetoothAdapter.STATE_ON));run(100);assertNull(m.problem);
  ac.pause().stop();run(5000);assertEquals(M5.LOOK,m.state);ac.start().resume();run(30000);assertNotEquals(M5.OFF,m.state);ac.pause().stop();run(21000);assertEquals("gives the board's place back",M5.OFF,m.state);ac.start().resume();run(100);assertEquals(M5.LOOK,m.state);ac.pause().stop().destroy();}
 @Test @Config(sdk=33,qualifiers="th-w600dp-h800dp-port-hdpi") public void erg()throws Exception{open(true,true);joins();
  says(st("none",0,0,0,0,0,"",0,0));tap(a,"เลือก Smart Trainer");AlertDialog d=(AlertDialog)ShadowDialog.getLatestDialog();sent();says("{\"d\":\"c1:22:33:44:55:77\",\"y\":1,\"n\":\"ASSIOMA 12\",\"r\":-50,\"f\":0}");says("{\"scan\":0}");System.out.println("E0 "+shadowOf(d).getTitle());assertEquals(0,d.getListView().getAdapter().getCount());d.dismiss();
  MO=0;says(st("trainer",120,88,24.1,2,2,"KICKR CORE",1,1));System.out.println("E1 "+T(a));assertTrue(T(a).contains("ERG ปิดอยู่"));shot(a,900,1200,"f_ergoff");
  MO=5;MV=150;says(st("trainer",151,88,28.1,2,2,"KICKR CORE",1,1));System.out.println("E2 "+T(a));assertTrue(T(a).contains("ERG 150 W"));shot(a,900,1200,"g_erg");
  MO=17;MV=-250;says(st("trainer",151,88,28.1,2,2,"KICKR CORE",1,1));assertTrue(T(a).contains("ความชัน -2.5%"));MO=0;
  says(st("trainer",0,0,0,2,1,"KICKR CORE",0,0));System.out.println("E3 away "+T(a));says(st("trainer",151,88,28.1,2,2,"ASSIOMA",0,0));System.out.println("E4 meter "+T(a));for(String x:T(a))assertFalse(x.contains("ERG"));
  says("{\"v\":\"1.2\",\"s\":\"trainer\",\"p\":99,\"c\":80,\"k\":20,\"w\":1,\"t\":2,\"tn\":\"K\",\"ta\":\"x\",\"e\":1,\"a\":0}");System.out.println("E5 old board "+T(a));}
 @Test @Config(sdk=33,qualifiers="th-w800dp-h560dp-land-hdpi") public void wide()throws Exception{open(true,true);joins();MO=5;MV=210;says(st("trainer",212,89,33.4,2,2,"KICKR CORE 5A12",1,1));MO=0;shot(a,1200,840,"d_wide");}
 @Test @Config(sdk=33,qualifiers="th-w360dp-h640dp-port-xhdpi") public void small()throws Exception{open(true,true);joins();MO=5;MV=1200;says(st("trainer",1212,89,33.4,2,2,"KICKR CORE 5A12",1,1));MO=0;shot(a,720,1280,"e_small");}
 @Test @Config(sdk=33) public void refused(){open(false,true);System.out.println("R1 "+T(a));assertEquals(M5.OFF,m.state);a.onRequestPermissionsResult(1,P,new int[]{-1,-1});System.out.println("R2 "+T(a));shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(P);ac.pause().stop().start().resume();run(50);assertEquals(M5.LOOK,m.state);}
 @Test @Config(sdk=33) public void radioOff(){open(true,false);System.out.println("O "+T(a));assertEquals(M5.OFF,m.state);TextView t=f(a.findViewById(android.R.id.content),"Bluetooth ปิดอยู่ · แตะที่นี่เพื่อเปิด");t.performClick();assertEquals(BluetoothAdapter.ACTION_REQUEST_ENABLE,shadowOf(a).getNextStartedActivityForResult().intent.getAction());}
 @Test @Config(sdk=28) public void olderAndroid(){Application app=RuntimeEnvironment.getApplication();shadowOf(app).grantPermissions("android.permission.ACCESS_FINE_LOCATION","android.permission.ACCESS_COARSE_LOCATION");android.location.LocationManager l=(android.location.LocationManager)app.getSystemService(Context.LOCATION_SERVICE);shadowOf(l).setProviderEnabled("gps",false);shadowOf(l).setProviderEnabled("network",false);open(false,true);System.out.println("L "+T(a));assertEquals(M5.OFF,m.state);shadowOf(l).setProviderEnabled("gps",true);ac.pause().stop().start().resume();assertEquals(M5.LOOK,m.state);}
}
