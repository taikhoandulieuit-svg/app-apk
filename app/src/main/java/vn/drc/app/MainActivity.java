package vn.drc.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.text.InputType;
import android.text.method.DigitsKeyListener;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
    private LinearLayout root;
    private EditText name, fresh, dry, minus, total, price;
    private TextView result, history;
    private SharedPreferences prefs;
    private String pending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("drc", MODE_PRIVATE);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        root.setPadding(pad, pad, pad, pad);

        name = field("Tên người bán / lô mủ", false);
        fresh = field("Khối lượng mẫu tươi (g)", true);
        dry = field("Khối lượng mẫu sau khi nướng (g)", true);
        minus = field("Trừ độ (để 0 nếu không trừ)", true);
        total = field("Tổng mủ nước (kg), không bắt buộc", true);
        price = field("Giá 1 kg mủ quy khô (đồng), không bắt buộc", true);
        minus.setText(prefs.getString("minus", "0"));

        button("TÍNH DRC", this::calculate);
        result = text(22);
        button("LƯU KẾT QUẢ", this::save);
        button("XÓA LỊCH SỬ", this::confirmClear);
        history = text(16);
        history.setText(prefs.getString("history", ""));

        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.addView(root);
        setContentView(scroll);
    }

    private EditText field(String label, boolean number) {
        TextView t = text(14);
        t.setText(label);
        EditText e = new EditText(this);
        e.setSingleLine(true);
        if (number) {
            e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
            e.setKeyListener(DigitsKeyListener.getInstance("0123456789.,"));
        }
        root.addView(e);
        return e;
    }

    private TextView text(int size) {
        TextView t = new TextView(this);
        t.setTextSize(size);
        root.addView(t);
        return t;
    }

    private void button(String label, Runnable action) {
        Button b = new Button(this);
        b.setText(label);
        b.setOnClickListener(v -> action.run());
        root.addView(b);
    }

    // Chấp nhận cả dấu phẩy và dấu chấm làm dấu thập phân. Ô trống = 0, sai = -1.
    private double number(EditText e) {
        String s = e.getText().toString().trim().replace(',', '.');
        if (s.isEmpty()) return 0;
        try {
            return Double.parseDouble(s);
        } catch (NumberFormatException ex) {
            return -1;
        }
    }

    private void calculate() {
        pending = null;
        double f = number(fresh), d = number(dry), m = number(minus);
        double kg = number(total);
        // Giá tiền là số nguyên: bỏ dấu phân cách hàng nghìn
        String p = price.getText().toString().replace(".", "").replace(",", "");
        double unit;
        try {
            unit = p.isEmpty() ? 0 : Double.parseDouble(p);
        } catch (NumberFormatException ex) {
            unit = -1;
        }
        if (f <= 0 || d <= 0 || d > f || m < 0 || kg < 0 || unit < 0) {
            result.setText("Kiểm tra lại số: mẫu sau nướng phải lớn hơn 0 và không nặng hơn mẫu tươi.");
            return;
        }
        double drc = d / f * 100 - m;
        if (drc <= 0) {
            result.setText("Số trừ độ lớn hơn DRC đo được.");
            return;
        }
        String out = String.format(Locale.US, "DRC: %.2f %%", drc);
        if (kg > 0) {
            double dryKg = kg * drc / 100;
            out += String.format(Locale.US, "\nMủ quy khô: %.2f kg", dryKg);
            if (unit > 0) out += String.format(Locale.US, "\nThành tiền: %,.0f đồng", dryKg * unit);
        }
        result.setText(out);
        prefs.edit().putString("minus", minus.getText().toString()).apply();
        String time = new SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.US).format(new Date());
        pending = time + "  " + name.getText().toString().trim() + "\n"
                + String.format(Locale.US, "Tươi %.2f g, khô %.2f g, trừ %.2f\n", f, d, m)
                + out + "\n\n";
    }

    private void save() {
        if (pending == null) {
            result.setText("Bấm TÍNH DRC trước khi lưu.");
            return;
        }
        String all = pending + prefs.getString("history", "");
        prefs.edit().putString("history", all).apply();
        history.setText(all);
        pending = null;
    }

    private void confirmClear() {
        new AlertDialog.Builder(this)
                .setMessage("Xóa toàn bộ lịch sử?")
                .setPositiveButton("Xóa", (dialog, which) -> {
                    prefs.edit().remove("history").apply();
                    history.setText("");
                })
                .setNegativeButton("Không", null)
                .show();
    }
}
