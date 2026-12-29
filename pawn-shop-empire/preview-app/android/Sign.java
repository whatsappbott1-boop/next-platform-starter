import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

/** java -cp apksig.jar Sign.java in.apk out.apk keystore password alias: signs, then checks the result as Android 8 and later do. */
public class Sign {
    public static void main(String[] a) throws Exception {
        KeyStore k = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(a[2])) { k.load(in, a[3].toCharArray()); }
        ApkSigner.SignerConfig who = new ApkSigner.SignerConfig.Builder("preview", (PrivateKey) k.getKey(a[4], a[3].toCharArray()), Collections.singletonList((X509Certificate) k.getCertificate(a[4]))).build();
        new ApkSigner.Builder(Collections.singletonList(who)).setInputApk(new File(a[0])).setOutputApk(new File(a[1])).setMinSdkVersion(26).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).build().sign();
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[1])).setMinCheckedPlatformVersion(26).build().verify();
        r.getAllErrors().forEach(System.err::println);
        System.out.println("signature valid: " + r.isVerified());
        if (!r.isVerified()) System.exit(1);
    }
}
