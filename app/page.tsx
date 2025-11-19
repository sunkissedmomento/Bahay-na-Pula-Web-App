"use client";
import React, { useState, useEffect } from 'react';
import { Thermometer, Droplets, Wifi, Lock, Activity, RefreshCw, Database, Plus, Trash2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

// Firebase configuration
const FIREBASE_CONFIG = {
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL
};


export default function WeatherDashboard() {
  const [weatherData, setWeatherData] = useState({ temperature: 0, humidity: 0, timestamp: null as number | null });
  const [nfcScans, setNfcScans] = useState<Array<{ id: string; uid: string; timestamp: number; authorized: boolean }>>([]);
  const [lastNfcScan, setLastNfcScan] = useState<{ uid: string; authorized: boolean } | null>(null);
  const [authorizedIds, setAuthorizedIds] = useState<string[]>([]);
  const [newId, setNewId] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [weatherHistory, setWeatherHistory] = useState<Array<{ id: string; temperature: number; humidity: number; timestamp: number }>>([]);
  const [led1, setLed1] = useState(false);
  const [led2, setLed2] = useState(false);
  const [doorLocked, setDoorLocked] = useState(true);
  const [unlockTimer, setUnlockTimer] = useState<number | null>(null);
  const [darkTheme, setDarkTheme] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastProcessedScan, setLastProcessedScan] = useState<string>("");

  // Fetch current weather data
  const fetchWeatherData = async () => {
    try {
      const response = await fetch(`${FIREBASE_CONFIG.databaseURL}/weather/current.json`);
      const data = await response.json();
      
      if (data) {
        setWeatherData({
          temperature: data.temperature || 0,
          humidity: data.humidity || 0,
          timestamp: data.timestamp || Date.now()
        });
        setIsConnected(true);
      }
    } catch (error) {
      console.error('Error fetching weather data:', error);
      setIsConnected(false);
    }
  };

  // Fetch authorized IDs
  const fetchAuthorizedIds = async () => {
    try {
      const response = await fetch(`${FIREBASE_CONFIG.databaseURL}/door/authorizedIds.json`);
      const data = await response.json();
      if (data) {
        setAuthorizedIds(Array.isArray(data) ? data : Object.values(data));
      }
    } catch (error) {
      console.error('Error fetching authorized IDs:', error);
    }
  };

  // Fetch NFC scans
  const fetchNfcData = async () => {
    try {
      const response = await fetch(`${FIREBASE_CONFIG.databaseURL}/nfc/scans.json?orderBy="$key"&limitToLast=10`);
      const data = (await response.json()) as Record<string, { uid?: string; timestamp?: number }> | null;
      
      if (data) {
        const scansArray = Object.entries(data).map(([key, value]) => {
          const uid = value?.uid ?? 'Unknown';
          const authorized = authorizedIds.includes(uid);
          return {
            id: key,
            uid,
            timestamp: value?.timestamp ?? Date.now(),
            authorized
          };
        }).reverse();
        
        setNfcScans(scansArray);
      }

      // Fetch last scan
      const lastScanResponse = await fetch(`${FIREBASE_CONFIG.databaseURL}/nfc/lastScan.json`);
      const lastScan = await lastScanResponse.json();
      
      console.log('Last scan:', lastScan);
      console.log('Authorized IDs:', authorizedIds);
      console.log('Last processed:', lastProcessedScan);
      
      if (lastScan && lastScan !== lastProcessedScan) {
        setLastProcessedScan(lastScan);
        
        // Trim and normalize both the scan and authorized IDs
        const normalizedScan = String(lastScan).trim();
        const authorized = authorizedIds.some(id => String(id).trim() === normalizedScan);
        
        console.log('Normalized scan:', normalizedScan);
        console.log('Is authorized:', authorized);
        
        setLastNfcScan({ uid: normalizedScan, authorized });
        
        if (authorized) {
          console.log('✅ UNLOCKING DOOR');
          // Unlock door
          setDoorLocked(false);
          setUnlockTimer(10);
          
          // Update Firebase door status
          await fetch(`${FIREBASE_CONFIG.databaseURL}/door/locked.json`, {
            method: "PUT",
            body: JSON.stringify(0),
            headers: { "Content-Type": "application/json" },
          });
          
          // Lock after 10 seconds
          setTimeout(async () => {
            console.log('🔒 LOCKING DOOR');
            setDoorLocked(true);
            setUnlockTimer(null);
            await fetch(`${FIREBASE_CONFIG.databaseURL}/door/locked.json`, {
              method: "PUT",
              body: JSON.stringify(1),
              headers: { "Content-Type": "application/json" },
            });
          }, 10000);
        } else {
          console.log('❌ ACCESS DENIED - Door remains locked');
          setDoorLocked(true);
        }
      }
    } catch (error) {
      console.error('Error fetching NFC data:', error);
    }
  };

  // Fetch weather history
  const fetchWeatherHistory = async () => {
    try {
      const response = await fetch(`${FIREBASE_CONFIG.databaseURL}/weather/history.json?orderBy="$key"&limitToLast=20`);
      const data = (await response.json()) as Record<string, { temperature?: number; humidity?: number; timestamp?: number }> | null;
      
      if (data) {
        const historyArray = Object.entries(data).map(([key, value]) => ({
          id: key,
          temperature: value?.temperature ?? 0,
          humidity: value?.humidity ?? 0,
          timestamp: value?.timestamp ?? Date.now()
        })).reverse();
        
        setWeatherHistory(historyArray);
      }
    } catch (error) {
      console.error('Error fetching weather history:', error);
    }
  };

  // Fetch LED states
  const fetchLedStates = async () => {
    try {
      const res1 = await fetch(`${FIREBASE_CONFIG.databaseURL}/devices/led1.json`);
      const res2 = await fetch(`${FIREBASE_CONFIG.databaseURL}/devices/led2.json`);
      const val1 = await res1.json();
      const val2 = await res2.json();
      setLed1(val1 === 1);
      setLed2(val2 === 1);
    } catch (error) {
      console.error("Error fetching LED states:", error);
    }
  };

  // Toggle LED
  const toggleLED = async (led: "led1" | "led2", state: boolean) => {
    try {
      await fetch(`${FIREBASE_CONFIG.databaseURL}/devices/${led}.json`, {
        method: "PUT",
        body: JSON.stringify(state ? 1 : 0),
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      console.error(`Error toggling ${led}:`, error);
    }
  };

  // Add authorized ID
  const addAuthorizedId = async () => {
    if (!newId.trim()) return;
    
    try {
      const updatedIds = [...authorizedIds, newId.trim()];
      await fetch(`${FIREBASE_CONFIG.databaseURL}/door/authorizedIds.json`, {
        method: "PUT",
        body: JSON.stringify(updatedIds),
        headers: { "Content-Type": "application/json" },
      });
      setAuthorizedIds(updatedIds);
      setNewId("");
    } catch (error) {
      console.error("Error adding authorized ID:", error);
    }
  };

  // Remove authorized ID
  const removeAuthorizedId = async (id: string) => {
    try {
      const updatedIds = authorizedIds.filter(authId => authId !== id);
      await fetch(`${FIREBASE_CONFIG.databaseURL}/door/authorizedIds.json`, {
        method: "PUT",
        body: JSON.stringify(updatedIds),
        headers: { "Content-Type": "application/json" },
      });
      setAuthorizedIds(updatedIds);
    } catch (error) {
      console.error("Error removing authorized ID:", error);
    }
  };

  useEffect(() => {
    const initialFetch = async () => {
      await fetchAuthorizedIds();
      await fetchWeatherData();
      await fetchWeatherHistory();
      await fetchLedStates();
      setLoading(false);
    };
    
    initialFetch();

    const interval = setInterval(() => {
      fetchWeatherData();
      fetchWeatherHistory();
      fetchLedStates();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (authorizedIds.length > 0) {
      fetchNfcData();
      const nfcInterval = setInterval(fetchNfcData, 5000);
      return () => clearInterval(nfcInterval);
    }
  }, [authorizedIds, lastProcessedScan]);

  // Timer countdown effect
  useEffect(() => {
    if (unlockTimer !== null && unlockTimer > 0) {
      const timer = setTimeout(() => {
        setUnlockTimer(unlockTimer - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [unlockTimer]);

  const formatTimestamp = (timestamp: number | null | undefined): string => {
    if (timestamp == null) return 'N/A';
    return new Date(timestamp).toLocaleString();
  };

  const formatTime = (timestamp: number): string => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getTemperatureColor = (temp: number): string => {
    if (temp < 18) return 'text-blue-600';
    if (temp < 25) return 'text-emerald-600';
    if (temp < 30) return 'text-amber-600';
    return 'text-orange-600';
  };

  const getHumidityColor = (humidity: number): string => {
    if (humidity < 30) return 'text-amber-600';
    if (humidity < 60) return 'text-emerald-600';
    return 'text-blue-600';
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${darkTheme ? 'bg-gradient-to-br from-gray-900 to-gray-800' : 'bg-gradient-to-br from-blue-50 to-indigo-100'}`}>
        <div className="text-center">
          <RefreshCw className={`w-12 h-12 animate-spin mx-auto mb-4 ${darkTheme ? 'text-indigo-400' : 'text-indigo-600'}`} />
          <p className={`text-xl ${darkTheme ? 'text-gray-300' : 'text-gray-700'}`}>Loading Dashboard...</p>
        </div>
      </div>
    );
  }

  // Prepare chart data
  const chartData = weatherHistory.map(entry => ({
    time: formatTime(entry.timestamp),
    temperature: parseFloat(entry.temperature.toFixed(1)),
    humidity: parseFloat(entry.humidity.toFixed(0))
  })).reverse();

  return (
    <div className={`min-h-screen p-4 md:p-8 transition-colors ${darkTheme ? 'bg-gradient-to-br from-gray-900 to-gray-800' : 'bg-gradient-to-br from-blue-50 to-indigo-100'}`}>
      <div className="max-w-7xl mx-auto">
        {/* Header with Theme Toggle */}
        <div className="mb-8">
          <div className="flex justify-end mb-4">
            <button
              onClick={() => setDarkTheme(!darkTheme)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all ${
                darkTheme 
                  ? 'bg-gray-700 text-yellow-300 hover:bg-gray-600' 
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {darkTheme ? '☀️ Light Mode' : '🌙 Dark Mode'}
            </button>
          </div>
          <div className="text-center">
            <h1 className={`text-4xl md:text-5xl font-bold mb-2 ${darkTheme ? 'text-white' : 'text-gray-800'}`}>
              Bahay na Pula
            </h1>
            <p className={`flex items-center justify-center gap-2 ${darkTheme ? 'text-gray-300' : 'text-gray-600'}`}>
              <Database className="w-4 h-4" />
              Real-time monitoring with Firebase
            </p>
          </div>
        </div>

        {/* Connection Status */}
        <div className="mb-6 flex justify-center">
          <div className={`flex items-center gap-2 px-4 py-2 rounded-full ${isConnected ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
            <Wifi className="w-4 h-4" />
            <span className="font-medium">{isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
        </div>

        {/* Main Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Temperature Card */}
          <div className={`rounded-2xl shadow-xl p-6 border-2 ${darkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-xl font-semibold ${darkTheme ? 'text-gray-200' : 'text-gray-700'}`}>Temperature</h2>
              <Thermometer className="w-8 h-8 text-red-500" />
            </div>
            <div className="text-center">
              <p className={`text-6xl font-bold ${getTemperatureColor(weatherData.temperature)}`}>
                {weatherData.temperature.toFixed(1)}°C
              </p>
              <p className={`text-sm mt-2 ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>
                Last updated: {formatTimestamp(weatherData.timestamp)}
              </p>
            </div>
          </div>

          {/* Humidity Card */}
          <div className={`rounded-2xl shadow-xl p-6 border-2 ${darkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-xl font-semibold ${darkTheme ? 'text-gray-200' : 'text-gray-700'}`}>Humidity</h2>
              <Droplets className="w-8 h-8 text-blue-500" />
            </div>
            <div className="text-center">
              <p className={`text-6xl font-bold ${getHumidityColor(weatherData.humidity)}`}>
                {weatherData.humidity.toFixed(0)}%
              </p>
              <p className={`text-sm mt-2 ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>
                Last updated: {formatTimestamp(weatherData.timestamp)}
              </p>
            </div>
          </div>
        </div>

        {/* Room Lighting Controls */}
        <div className={`rounded-2xl shadow-xl p-6 border-2 mb-8 ${darkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
          <h2 className={`text-2xl font-bold mb-6 ${darkTheme ? 'text-white' : 'text-gray-800'}`}>Room Lighting</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Living Room */}
            <div className={`rounded-xl p-6 border-2 ${darkTheme ? 'bg-gray-700 border-gray-600' : 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200'}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-lg font-semibold ${darkTheme ? 'text-gray-200' : 'text-gray-800'}`}>Living Room</h3>
                <div className={`w-4 h-4 rounded-full ${led1 ? 'bg-amber-500 shadow-lg shadow-amber-300' : 'bg-gray-300'}`}></div>
              </div>
              <button
                onClick={() => {
                  setLed1(!led1);
                  toggleLED("led1", !led1);
                }}
                className={`w-full py-3 px-4 rounded-lg font-medium transition-all ${
                  led1 
                    ? 'bg-amber-500 text-white hover:bg-amber-600 shadow-md' 
                    : darkTheme 
                      ? 'bg-gray-600 text-gray-200 hover:bg-gray-500'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {led1 ? 'Turn Off' : 'Turn On'}
              </button>
            </div>

            {/* Bedroom */}
            <div className={`rounded-xl p-6 border-2 ${darkTheme ? 'bg-gray-700 border-gray-600' : 'bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200'}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-lg font-semibold ${darkTheme ? 'text-gray-200' : 'text-gray-800'}`}>Bedroom</h3>
                <div className={`w-4 h-4 rounded-full ${led2 ? 'bg-blue-500 shadow-lg shadow-blue-300' : 'bg-gray-300'}`}></div>
              </div>
              <button
                onClick={() => {
                  setLed2(!led2);
                  toggleLED("led2", !led2);
                }}
                className={`w-full py-3 px-4 rounded-lg font-medium transition-all ${
                  led2 
                    ? 'bg-blue-500 text-white hover:bg-blue-600 shadow-md' 
                    : darkTheme
                      ? 'bg-gray-600 text-gray-200 hover:bg-gray-500'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {led2 ? 'Turn Off' : 'Turn On'}
              </button>
            </div>
          </div>
        </div>

        {/* Door Lock Section */}
        <div className={`rounded-2xl shadow-xl p-6 border-2 mb-8 ${darkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
          <div className="flex items-center gap-2 mb-6">
            <Lock className="w-6 h-6 text-purple-600" />
            <h2 className={`text-2xl font-bold ${darkTheme ? 'text-white' : 'text-gray-800'}`}>Door Lock System</h2>
          </div>

          {/* Door Status */}
          {lastNfcScan && (
            <div className={`mb-6 p-4 rounded-lg border-2 ${
              lastNfcScan.authorized 
                ? darkTheme ? 'bg-green-900 border-green-700' : 'bg-green-50 border-green-200'
                : darkTheme ? 'bg-red-900 border-red-700' : 'bg-red-50 border-red-200'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm mb-1 ${darkTheme ? 'text-gray-300' : 'text-gray-600'}`}>Last Card Scan:</p>
                  <p className={`text-lg font-mono font-bold ${
                    lastNfcScan.authorized 
                      ? darkTheme ? 'text-green-300' : 'text-green-700'
                      : darkTheme ? 'text-red-300' : 'text-red-700'
                  }`}>{lastNfcScan.uid}</p>
                </div>
                <div className="text-center">
                  <Lock className={`w-12 h-12 ${doorLocked ? 'text-red-500' : 'text-green-500'}`} />
                  <p className={`text-sm font-semibold mt-1 ${doorLocked ? 'text-red-500' : 'text-green-500'}`}>
                    {doorLocked ? 'LOCKED' : 'UNLOCKED'}
                  </p>
                  {unlockTimer !== null && unlockTimer > 0 && (
                    <p className={`text-xs mt-1 ${darkTheme ? 'text-gray-400' : 'text-gray-600'}`}>
                      Locking in {unlockTimer}s
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Add Authorized ID */}
          <div className="mb-6">
            <h3 className={`text-lg font-semibold mb-3 ${darkTheme ? 'text-gray-200' : 'text-gray-700'}`}>Add Authorized Card</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="Enter Card UID"
                className={`flex-1 px-4 py-2 rounded-lg border-2 font-mono ${
                  darkTheme 
                    ? 'bg-gray-700 border-gray-600 text-gray-200 placeholder-gray-400'
                    : 'bg-white border-gray-300 text-gray-800 placeholder-gray-400'
                }`}
              />
              <button
                onClick={addAuthorizedId}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Add
              </button>
            </div>
          </div>

          {/* Authorized IDs List */}
          <div>
            <h3 className={`text-lg font-semibold mb-3 ${darkTheme ? 'text-gray-200' : 'text-gray-700'}`}>Authorized Cards ({authorizedIds.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {authorizedIds.length === 0 ? (
                <p className={`text-center py-4 ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>No authorized cards</p>
              ) : (
                authorizedIds.map((id) => (
                  <div key={id} className={`flex items-center justify-between p-3 rounded-lg ${darkTheme ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <span className={`font-mono text-sm font-medium ${darkTheme ? 'text-gray-200' : 'text-gray-800'}`}>{id}</span>
                    <button
                      onClick={() => removeAuthorizedId(id)}
                      className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Scans */}
          <div className="mt-6">
            <h3 className={`text-lg font-semibold mb-3 ${darkTheme ? 'text-gray-200' : 'text-gray-700'}`}>Recent Scans</h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {nfcScans.length === 0 ? (
                <p className={`text-center py-4 ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>No scans yet</p>
              ) : (
                nfcScans.map((scan) => (
                  <div key={scan.id} className={`flex items-center justify-between p-3 rounded-lg transition-colors ${darkTheme ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <div className="flex items-center gap-3">
                      <Lock className={`w-5 h-5 ${scan.authorized ? 'text-green-600' : 'text-red-600'}`} />
                      <span className={`font-mono text-sm font-medium ${darkTheme ? 'text-gray-200' : 'text-gray-800'}`}>{scan.uid}</span>
                      <span className={`text-xs px-2 py-1 rounded ${
                        scan.authorized 
                          ? 'bg-green-100 text-green-700' 
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {scan.authorized ? 'AUTHORIZED' : 'DENIED'}
                      </span>
                    </div>
                    <span className={`text-xs ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>{formatTimestamp(scan.timestamp)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Weather History Graph */}
        <div className={`rounded-2xl shadow-xl p-6 border-2 ${darkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
          <div className="flex items-center gap-2 mb-6">
            <Activity className="w-6 h-6 text-green-600" />
            <h2 className={`text-2xl font-bold ${darkTheme ? 'text-white' : 'text-gray-800'}`}>Weather History</h2>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={darkTheme ? '#374151' : '#e5e7eb'} />
                <XAxis 
                  dataKey="time" 
                  stroke={darkTheme ? '#9ca3af' : '#6b7280'}
                  style={{ fontSize: '12px' }}
                />
                <YAxis 
                  yAxisId="temp"
                  stroke={darkTheme ? '#9ca3af' : '#6b7280'}
                  style={{ fontSize: '12px' }}
                />
                <YAxis 
                  yAxisId="humidity"
                  orientation="right"
                  stroke={darkTheme ? '#9ca3af' : '#6b7280'}
                  style={{ fontSize: '12px' }}
                />
                <Tooltip 
                  contentStyle={{
                    backgroundColor: darkTheme ? '#1f2937' : '#ffffff',
                    border: `1px solid ${darkTheme ? '#374151' : '#e5e7eb'}`,
                    borderRadius: '8px',
                    color: darkTheme ? '#f3f4f6' : '#1f2937'
                  }}
                />
                <Legend />
                <Line 
                  yAxisId="temp"
                  type="monotone" 
                  dataKey="temperature" 
                  stroke="#ef4444" 
                  strokeWidth={2}
                  dot={{ fill: '#ef4444' }}
                  name="Temperature (°C)"
                />
                <Line 
                  yAxisId="humidity"
                  type="monotone" 
                  dataKey="humidity" 
                  stroke="#3b82f6" 
                  strokeWidth={2}
                  dot={{ fill: '#3b82f6' }}
                  name="Humidity (%)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Footer */}
        <div className={`mt-8 text-center text-sm ${darkTheme ? 'text-gray-400' : 'text-gray-500'}`}>
          <p>Bahay na Pula v2.0 • Real-time Firebase Integration</p>
        </div>
      </div>
    </div>
  );
}