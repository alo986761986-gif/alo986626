package it.napolicarte.game;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.*;
import android.graphics.Color;
import android.text.method.PasswordTransformationMethod;
import com.google.firebase.auth.*;
import com.google.android.gms.auth.api.signin.*;
import com.google.android.gms.common.api.ApiException;
public final class AccountActivity extends Activity {
 private FirebaseAuth auth;
 private LinearLayout panel;
 private EditText email,password,confirm,name;
 private TextView status;
 private static final int GOLD=0xffffda82, INK=0xff183e34;
 private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 private android.graphics.drawable.GradientDrawable bg(int a,int b,int radius){android.graphics.drawable.GradientDrawable d=new android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,new int[]{a,b});d.setCornerRadius(dp(radius));return d;}

 private boolean register,busy;
 private GoogleSignInClient google;
 private static final int GOOGLE=707;
 private boolean googleBusy=false;
 private androidx.credentials.CredentialManager credentialManager;
 @Override public void onCreate(Bundle b){super.onCreate(b);try{auth=FirebaseAuth.getInstance();}catch(Exception e){auth=null;}render();}

 // FX134 Cartoon Royale: native login & signed-in account screens.
 // UI only. Keep Firebase, Google Credential Manager, privacy links and all callbacks unchanged.
 private static final int BG_DARK=0xff062c2a, BG_MID=0xff09543d, GOLD_LIGHT=0xffffe7ad, GOLD_EDGE=0xffdfb66a;
 private static final int PAPER=0xfffff3d9, SOFT=0xffd5ebdc, DEEP=0xff123c31;

 private android.graphics.drawable.GradientDrawable shape(int top,int bottom,int radius,int stroke){
   android.graphics.drawable.GradientDrawable d=bg(top,bottom,radius);
   if(stroke!=0)d.setStroke(dp(2),stroke);
   return d;
 }
 private void gap(LinearLayout container,int height){
   android.view.View v=new android.view.View(this);
   container.addView(v,new LinearLayout.LayoutParams(1,dp(height)));
 }
 private TextView text(String value,int sp,boolean title,boolean center){
   TextView t=new TextView(this);
   t.setText(value==null?"":value);
   t.setTextColor(title?GOLD_LIGHT:PAPER);
   t.setTextSize(sp);
   t.setGravity(center?android.view.Gravity.CENTER:android.view.Gravity.START);
   if(title)t.setTypeface(android.graphics.Typeface.create("serif",android.graphics.Typeface.BOLD));
   t.setIncludeFontPadding(false);
   t.setLineSpacing(dp(2),1f);
   return t;
 }
 private void sectionTitle(String name,String subtitle){
   TextView t=text(name,22,true,false);
   panel.addView(t,new LinearLayout.LayoutParams(-1,-2));
   if(subtitle!=null&&!subtitle.isEmpty()){
     TextView sub=text(subtitle,13,false,false);
     sub.setTextColor(SOFT);
     LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(5);
     panel.addView(sub,lp);
   }
   gap(panel,17);
 }
 private EditText field(String hint,int type){
   EditText e=new EditText(this);
   e.setHint(hint);e.setSingleLine(true);e.setInputType(type);
   e.setTextColor(DEEP);e.setHintTextColor(0xff627468);
   e.setTextSize(16);e.setPadding(dp(16),dp(8),dp(16),dp(8));
   e.setBackground(shape(0xfffff9ec,0xfff0e1c5,15,GOLD_EDGE));
   e.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_AUTO);
   LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(52));
   lp.bottomMargin=dp(11);panel.addView(e,lp);
   return e;
 }
 private TextView action(String text,Runnable run,int style){
   TextView b=text(text,style==3?12:15,false,true);
   b.setTextColor(style==0?DEEP:PAPER);
   b.setTypeface(null,android.graphics.Typeface.BOLD);
   b.setGravity(android.view.Gravity.CENTER);
   b.setMinHeight(dp(style==3?46:51));
   b.setPadding(dp(style==3?7:10),dp(7),dp(style==3?7:10),dp(7));
   int top=style==0?0xffffe6a9:style==1?0xff217f60:style==2?0xff174c3d:0xff0c513e;
   int bottom=style==0?0xffe3a348:style==1?0xff07563e:style==2?0xff073c31:0xff073e33;
   android.graphics.drawable.GradientDrawable back=shape(top,bottom,13,style==0?0xffffffd1:GOLD_EDGE);
   b.setBackground(new android.graphics.drawable.RippleDrawable(
     android.content.res.ColorStateList.valueOf(0x66ffffff),back,null));
   b.setElevation(dp(2));b.setClickable(true);b.setFocusable(true);
   b.setContentDescription(text);
   b.setOnClickListener(v->{if(!busy)run.run();});
   return b;
 }
 private void fullAction(String text,Runnable run,int kind){
   TextView b=action(text,run,kind);
   LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
   lp.topMargin=dp(9);panel.addView(b,lp);
 }
 private void actionPair(String left,Runnable onLeft,String right,Runnable onRight){
   LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);
   TextView a=action(left,onLeft,1),b=action(right,onRight,1);
   LinearLayout.LayoutParams pa=new LinearLayout.LayoutParams(0,dp(55),1f);
   pa.rightMargin=dp(5);row.addView(a,pa);
   LinearLayout.LayoutParams pb=new LinearLayout.LayoutParams(0,dp(55),1.3f);
   pb.leftMargin=dp(5);row.addView(b,pb);
   LinearLayout.LayoutParams wrap=new LinearLayout.LayoutParams(-1,-2);
   wrap.topMargin=dp(9);panel.addView(row,wrap);
 }
 private void legalLinks(){
   gap(panel,17);
   TextView line=text("PRIVACY E DATI",11,true,true);
   line.setLetterSpacing(.13f);panel.addView(line,new LinearLayout.LayoutParams(-1,-2));
   gap(panel,8);
   LinearLayout row=new LinearLayout(this);
   row.setOrientation(LinearLayout.HORIZONTAL);
   TextView privacy=action("Informativa privacy",()->PrivacyLinks.privacyPolicy(this),3);
   TextView deletion=action("Elimina account e dati",()->PrivacyLinks.accountDeletion(this),3);
   LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1f);
   p.rightMargin=dp(4);row.addView(privacy,p);
   LinearLayout.LayoutParams q=new LinearLayout.LayoutParams(0,-2,1.15f);
   q.leftMargin=dp(4);row.addView(deletion,q);
   panel.addView(row,new LinearLayout.LayoutParams(-1,-2));
   TextView note=text("Il link di eliminazione apre la procedura di richiesta all’assistenza: non elimina automaticamente i dati.",11,false,true);
   note.setTextColor(0xffc9dfd1);
   LinearLayout.LayoutParams noteLp=new LinearLayout.LayoutParams(-1,-2);
   noteLp.topMargin=dp(11);panel.addView(note,noteLp);
 }
 private void enter(){startActivity(new Intent(this,MainActivity.class));finish();}
 private boolean ready(){if(auth==null){status.setText("Firebase non configurato.");return false;}return true;}
 private GoogleSignInClient client(){if(google==null){google=GoogleSignIn.getClient(this,new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN).requestEmail().requestIdToken(getString(R.string.default_web_client_id)).build());}return google;}
 private void statusBox(){
   status=text(auth==null?"Servizio account non disponibile.":"",13,false,true);
   status.setTextColor(0xffffecae);
   status.setPadding(dp(8),dp(5),dp(8),dp(7));
   status.setVisibility(auth==null?android.view.View.VISIBLE:android.view.View.GONE);
   status.addTextChangedListener(new android.text.TextWatcher(){
     public void beforeTextChanged(CharSequence t,int start,int count,int after){}
     public void onTextChanged(CharSequence t,int start,int before,int count){
       status.setVisibility(t!=null&&t.length()>0?android.view.View.VISIBLE:android.view.View.GONE);
     }
     public void afterTextChanged(android.text.Editable t){}
   });
   panel.addView(status,new LinearLayout.LayoutParams(-1,-2));
 }
 private void accountCard(FirebaseUser user){
   LinearLayout card=new LinearLayout(this);
   card.setGravity(android.view.Gravity.CENTER_VERTICAL);
   card.setOrientation(LinearLayout.HORIZONTAL);
   card.setPadding(dp(12),dp(12),dp(12),dp(12));
   card.setBackground(shape(0xff227e60,0xff064632,16,GOLD_EDGE));
   TextView icon=text("♛",28,true,true);
   icon.setGravity(android.view.Gravity.CENTER);
   icon.setBackground(shape(0xffffe5a2,0xffca963f,14,0xffffedbc));
   icon.setTextColor(0xff12432f);
   LinearLayout.LayoutParams pic=new LinearLayout.LayoutParams(dp(57),dp(57));
   pic.rightMargin=dp(12);card.addView(icon,pic);
   LinearLayout nameAndEmail=new LinearLayout(this);
   nameAndEmail.setOrientation(LinearLayout.VERTICAL);
   String display=user.getDisplayName();
   if(display==null||display.trim().isEmpty())display="Giocatore";
   TextView nameLabel=text(display,19,true,false);
   nameLabel.setMaxLines(2);nameLabel.setEllipsize(android.text.TextUtils.TruncateAt.END);
   nameAndEmail.addView(nameLabel);
   String mail=user.getEmail();
   TextView mailLabel=text(mail==null?"Account Google":mail,13,false,false);
   mailLabel.setTextColor(SOFT);
   mailLabel.setMaxLines(2);mailLabel.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
   LinearLayout.LayoutParams emailLp=new LinearLayout.LayoutParams(-1,-2);
   emailLp.topMargin=dp(5);nameAndEmail.addView(mailLabel,emailLp);
   card.addView(nameAndEmail,new LinearLayout.LayoutParams(0,-2,1f));
   panel.addView(card,new LinearLayout.LayoutParams(-1,-2));
 }
 private void render(){
   ScrollView scroll=new ScrollView(this);
   scroll.setFillViewport(true);scroll.setClipToPadding(false);
   androidx.core.view.WindowCompat.setDecorFitsSystemWindows(getWindow(),false);
   getWindow().setStatusBarColor(BG_DARK);
   getWindow().setNavigationBarColor(BG_DARK);
   androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(scroll,(view,insets)->{
     androidx.core.graphics.Insets safe=insets.getInsets(
       androidx.core.view.WindowInsetsCompat.Type.systemBars()|
       androidx.core.view.WindowInsetsCompat.Type.displayCutout());
     androidx.core.graphics.Insets keyboard=insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.ime());
     view.setPadding(safe.left,safe.top,safe.right,Math.max(safe.bottom,keyboard.bottom));
     return insets;
   });
   scroll.setBackground(shape(0xff042b29,0xff075240,0,0));
   LinearLayout outer=new LinearLayout(this);
   outer.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
   outer.setOrientation(LinearLayout.VERTICAL);
   outer.setPadding(dp(13),dp(14),dp(13),dp(22));
   scroll.addView(outer,new ScrollView.LayoutParams(-1,-2));
   int wDp=(int)(getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density);
   int cardWidth=dp(Math.min(440,Math.max(275,wDp-26)));
   // Gold-edged miniature cartoon playing-card emblem.
   TextView icon=text("🃏",37,true,true);
   icon.setGravity(android.view.Gravity.CENTER);
   icon.setBackground(shape(0xff268565,0xff09604c,20,GOLD_EDGE));
   icon.setElevation(dp(5));
   LinearLayout.LayoutParams badge=new LinearLayout.LayoutParams(dp(78),dp(78));
   badge.bottomMargin=dp(9);outer.addView(icon,badge);
   TextView title=text("NAPOLI CARTE 3D",27,true,true);
   title.setLetterSpacing(.025f);
   outer.addView(title,new LinearLayout.LayoutParams(-1,-2));
   TextView sub=text("♠  Il tavolo di tutti ti aspetta  ♥",13,false,true);
   sub.setTextColor(0xffd1ecdf);
   LinearLayout.LayoutParams subLp=new LinearLayout.LayoutParams(-1,-2);
   subLp.topMargin=dp(7);subLp.bottomMargin=dp(14);outer.addView(sub,subLp);
   panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
   panel.setPadding(dp(16),dp(18),dp(16),dp(18));
   panel.setBackground(shape(0xff167a58,0xff043c32,22,GOLD_EDGE));
   panel.setElevation(dp(5));
   outer.addView(panel,new LinearLayout.LayoutParams(Math.min(cardWidth,dp(wDp-26)),-2));
   setContentView(scroll);
   FirebaseUser user=auth==null?null:auth.getCurrentUser();
   sectionTitle(user!=null?"Bentornato al tavolo":register?"Crea il tuo giocatore":"Accedi e gioca",
     user!=null?"Il tuo profilo è pronto per la prossima partita.":register?"Un nickname e pochi dati per iniziare.":"Accedi o entra come ospite.");
   statusBox();
   if(user!=null){
     accountCard(user);
     gap(panel,11);
     fullAction("▶  Entra nel gioco",this::enter,0);
     if(!user.isEmailVerified())fullAction("✉  Invia email di verifica",()->user.sendEmailVerification().addOnCompleteListener(t->status.setText(t.isSuccessful()?"Email inviata.":"Invio non riuscito.")),1);
     fullAction("Disconnetti",()->{busy=true;status.setText("Disconnessione in corso…");PushDeviceManager.unlinkOnLogout(()->{auth.signOut();try{client().signOut();}catch(Exception e){}busy=false;render();});},2);
     legalLinks();
   }else{
     if(register)name=field("Nome giocatore",1);
     email=field("Email",33);password=field("Password",129);
     if(register)confirm=field("Conferma password",129);
     CheckBox check=new CheckBox(this);
     check.setText("Mostra password");check.setTextColor(PAPER);
     check.setTextSize(13);check.setPadding(0,0,0,0);
     check.setButtonTintList(android.content.res.ColorStateList.valueOf(GOLD_EDGE));
     panel.addView(check,new LinearLayout.LayoutParams(-1,dp(42)));
     check.setOnCheckedChangeListener((v,on)->{
       password.setTransformationMethod(on?null:PasswordTransformationMethod.getInstance());
       password.setSelection(password.length());
       if(register&&confirm!=null){
         confirm.setTransformationMethod(on?null:PasswordTransformationMethod.getInstance());
         confirm.setSelection(confirm.length());
       }
       check.setText(on?"Nascondi password":"Mostra password");
     });
     fullAction(register?"Crea account":"Accedi",this::submit,0);
     if(register){
       fullAction("Ho già un account",()->{register=false;render();},1);
     }else{
       actionPair("Registrati",()->{register=true;render();},
         "Password dimenticata",()->{
           if(!ready())return;
           String e=email.getText().toString().trim();
           if(e.isEmpty()){status.setText("Inserisci email.");return;}
           auth.sendPasswordResetEmail(e).addOnCompleteListener(t->
             status.setText(t.isSuccessful()?"Controlla la tua email.":"Richiesta non riuscita."));
         });
     }
     gap(panel,8);
     fullAction("Continua con Google",this::googleAccess,1);
     fullAction("Gioca come ospite",this::enter,2);
     legalLinks();
   }
   TextView footer=text("GAMES STUDIOS  ·  NAPOLI CARTE 3D",10,false,true);
   footer.setTextColor(0xffbbcfbf);
   footer.setLetterSpacing(.08f);
   LinearLayout.LayoutParams footLp=new LinearLayout.LayoutParams(-1,-2);
   footLp.topMargin=dp(16);outer.addView(footer,footLp);
 }
 private void googleAccess(){
  if(!ready()||googleBusy)return;
  final String serverId;
  try{serverId=getString(R.string.default_web_client_id).trim();}
  catch(Exception e){status.setText("Client OAuth web mancante: verifica google-services.json in Firebase.");return;}
  if(serverId.isEmpty()||!serverId.endsWith(".apps.googleusercontent.com")){
    status.setText("Client OAuth web non valido: aggiorna google-services.json da Firebase.");return;
  }
  googleBusy=true;busy=true;status.setText("Apertura accesso Google...");
  try{
   if(credentialManager==null)credentialManager=androidx.credentials.CredentialManager.create(this);
   com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption option=
      new com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption.Builder(serverId).build();
   androidx.credentials.GetCredentialRequest request=
      new androidx.credentials.GetCredentialRequest.Builder().addCredentialOption(option).build();
   credentialManager.getCredentialAsync(this,request,new android.os.CancellationSignal(),
      androidx.core.content.ContextCompat.getMainExecutor(this),
      new androidx.credentials.CredentialManagerCallback<androidx.credentials.GetCredentialResponse,androidx.credentials.exceptions.GetCredentialException>(){
       @Override public void onResult(androidx.credentials.GetCredentialResponse response){
        try{
         androidx.credentials.Credential cred=response.getCredential();
         if(!(cred instanceof androidx.credentials.CustomCredential)||
            !com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(cred.getType()))
            throw new IllegalArgumentException("Credenziale Google inattesa");
         String idToken=com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.createFrom(
           ((androidx.credentials.CustomCredential)cred).getData()).getIdToken();
         completeGoogle(idToken);
        }catch(Exception ex){googleBusy=false;busy=false;status.setText("Token Google non valido: "+ex.getClass().getSimpleName());}
       }
       @Override public void onError(androidx.credentials.exceptions.GetCredentialException error){
        googleBusy=false;busy=false;
        if(error instanceof androidx.credentials.exceptions.GetCredentialCancellationException){
          status.setText("Accesso Google annullato.");return;
        }
        status.setText("Google non disponibile ("+error.getClass().getSimpleName()+
          "). Controlla Play Services, provider Google e impronte SHA in Firebase.");
       }
      });
  }catch(Exception error){
   googleBusy=false;busy=false;
   status.setText("Avvio Google non riuscito: "+error.getClass().getSimpleName());
  }
 }
 private void completeGoogle(String idToken){
  if(auth==null||idToken==null||idToken.isEmpty()){
   googleBusy=false;busy=false;status.setText("Firebase o token Google non disponibile.");return;
  }
  auth.signInWithCredential(GoogleAuthProvider.getCredential(idToken,null)).addOnCompleteListener(t->{
   googleBusy=false;busy=false;
   if(t.isSuccessful()){render();return;}
   Exception ex=t.getException();
   String code=ex instanceof FirebaseAuthException?((FirebaseAuthException)ex).getErrorCode():"AUTH_FAILED";
   status.setText("Firebase Google ("+code+"). Abilita Google in Firebase Authentication e verifica il client OAuth web.");
  });
 }
 private void submit(){if(!ready())return;String e=email.getText().toString().trim(),p=password.getText().toString();if(e.isEmpty()||p.length()<6){status.setText("Inserisci email e password di almeno 6 caratteri.");return;}if(register&&(!p.equals(confirm.getText().toString())||name.getText().toString().trim().isEmpty())){status.setText("Controlla nome e conferma password.");return;}busy=true;status.setText("Connessione in corso...");if(register){String n=name.getText().toString().trim();auth.createUserWithEmailAndPassword(e,p).addOnCompleteListener(t->{busy=false;if(t.isSuccessful()){FirebaseUser u=auth.getCurrentUser();if(u!=null)u.updateProfile(new UserProfileChangeRequest.Builder().setDisplayName(n).build()).addOnCompleteListener(x->{u.sendEmailVerification();render();});else render();}else status.setText("Registrazione non riuscita. Controlla i dati e la connessione.");});}else auth.signInWithEmailAndPassword(e,p).addOnCompleteListener(t->{busy=false;if(t.isSuccessful())render();else status.setText("Accesso non riuscito. Controlla i dati e la connessione.");});}
 @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(req!=GOOGLE)return;try{GoogleSignInAccount a=GoogleSignIn.getSignedInAccountFromIntent(data).getResult(ApiException.class);if(a==null||a.getIdToken()==null||auth==null)throw new IllegalStateException();busy=true;auth.signInWithCredential(GoogleAuthProvider.getCredential(a.getIdToken(),null)).addOnCompleteListener(t->{busy=false;if(t.isSuccessful())render();else {Exception ex=t.getException();status.setText("Firebase: "+(ex instanceof FirebaseAuthException?((FirebaseAuthException)ex).getErrorCode():"autenticazione non riuscita"));}});}catch(ApiException e){busy=false;int code=e.getStatusCode();status.setText(code==10?"Google: configurazione OAuth o certificato SHA non corrispondente (10).":code==12501?"Accesso Google annullato.":"Accesso Google non riuscito (codice "+code+").");}catch(Exception e){busy=false;status.setText("Accesso Google non riuscito: "+e.getClass().getSimpleName());}}
}
