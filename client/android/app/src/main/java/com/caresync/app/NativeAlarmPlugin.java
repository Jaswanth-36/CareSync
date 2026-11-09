package com.caresync.app;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

@CapacitorPlugin(name = "NativeAlarm")
public class NativeAlarmPlugin extends Plugin {

    // Replaces every planned alarm with the list sent from the React app.
    @PluginMethod
    public void setAlarms(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        AlarmScheduler.saveAndSchedule(getContext(), alarms == null ? new JSONArray() : alarms);
        call.resolve();
    }

    // Returns (and clears) the answers given on the native alarm screen while the app was closed.
    @PluginMethod
    public void getResponses(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            ret.put("responses", new JSArray(AlarmScheduler.takeResponses(getContext())));
        } catch (Exception e) {
            // nothing to return
        }
        call.resolve(ret);
    }
}