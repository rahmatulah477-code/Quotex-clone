#!/usr/bin/env python3
"""
Comprehensive backend testing for Quotex Clone - Live Assets & SSE Streaming
Tests the NEW live-asset and SSE streaming features added to the backend
"""

import requests
import json
import time
import os
import threading
from typing import Dict, Any, Optional

# Get base URL from environment
BASE_URL = os.getenv('NEXT_PUBLIC_BASE_URL', 'https://fintech-trading-lab.preview.emergentagent.com')
API_BASE = f"{BASE_URL}/api"

# Pre-seeded user credentials
ADMIN_CREDS = {"email": "admin@trading.com", "password": "password"}
MASTER_CREDS = {"email": "masteruser@trading.com", "password": "password"}

class QuotexLiveTester:
    def __init__(self):
        self.admin_token = None
        self.master_token = None
        self.test_results = []
        
    def log_test(self, test_name: str, success: bool, details: str = ""):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name}")
        if details:
            print(f"   Details: {details}")
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details
        })
        
    def make_request(self, method: str, endpoint: str, data: Dict = None, 
                    token: str = None, params: Dict = None, timeout: int = 10) -> requests.Response:
        """Make HTTP request with proper headers"""
        url = f"{API_BASE}/{endpoint.lstrip('/')}"
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
            
        try:
            if method.upper() == "GET":
                response = requests.get(url, headers=headers, params=params, timeout=timeout)
            elif method.upper() == "POST":
                response = requests.post(url, headers=headers, json=data, timeout=timeout)
            elif method.upper() == "PUT":
                response = requests.put(url, headers=headers, json=data, timeout=timeout)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            print(f"   {method} {url} -> {response.status_code}")
            return response
        except Exception as e:
            print(f"   Request failed: {e}")
            raise
            
    def setup_auth(self):
        """Setup authentication tokens"""
        print("\n=== Setting up Authentication ===")
        
        # Admin login
        try:
            response = self.make_request("POST", "/auth/login", ADMIN_CREDS)
            if response.status_code == 200:
                data = response.json()
                self.admin_token = data.get("token")
                self.log_test("Admin login setup", True, "Admin token obtained")
            else:
                self.log_test("Admin login setup", False, f"Status {response.status_code}")
                return False
        except Exception as e:
            self.log_test("Admin login setup", False, f"Exception: {e}")
            return False
            
        # Master user login
        try:
            response = self.make_request("POST", "/auth/login", MASTER_CREDS)
            if response.status_code == 200:
                data = response.json()
                self.master_token = data.get("token")
                self.log_test("Master user login setup", True, "Master token obtained")
            else:
                self.log_test("Master user login setup", False, f"Status {response.status_code}")
                return False
        except Exception as e:
            self.log_test("Master user login setup", False, f"Exception: {e}")
            return False
            
        return True
        
    def test_live_assets_endpoint(self):
        """Test 1: GET /api/assets - should return BOTH OTC and LIVE assets"""
        print("\n=== Testing Live Assets Endpoint ===")
        
        try:
            response = self.make_request("GET", "/assets")
            if response.status_code == 200:
                data = response.json()
                assets = data.get("assets", [])
                
                # Expected OTC assets (8)
                otc_expected = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDJPY", "BTCUSD", "ETHUSD", "AAPL"]
                
                # Expected LIVE assets (13)
                live_expected = [
                    "BTCUSDT_LIVE", "ETHUSDT_LIVE", "SOLUSDT_LIVE", "BNBUSDT_LIVE",
                    "AAPL_LIVE", "TSLA_LIVE", "MSFT_LIVE", "NVDA_LIVE",
                    "EURUSD_LIVE", "GBPUSD_LIVE", "USDJPY_LIVE", "AUDUSD_LIVE", "XAUUSD_LIVE"
                ]
                
                # Check total count
                if len(assets) == 21:  # 8 OTC + 13 LIVE
                    otc_assets = [a for a in assets if a.get("kind") == "otc"]
                    live_assets = [a for a in assets if a.get("kind") == "live"]
                    
                    # Check OTC assets
                    otc_symbols = [a.get("symbol") for a in otc_assets]
                    if len(otc_assets) == 8 and all(sym in otc_symbols for sym in otc_expected):
                        self.log_test("OTC assets count and symbols", True, f"Found all 8 OTC assets: {otc_symbols}")
                    else:
                        self.log_test("OTC assets count and symbols", False, f"Expected 8 OTC, got {len(otc_assets)}: {otc_symbols}")
                        
                    # Check LIVE assets
                    live_symbols = [a.get("symbol") for a in live_assets]
                    if len(live_assets) == 13 and all(sym in live_symbols for sym in live_expected):
                        self.log_test("LIVE assets count and symbols", True, f"Found all 13 LIVE assets: {live_symbols}")
                    else:
                        self.log_test("LIVE assets count and symbols", False, f"Expected 13 LIVE, got {len(live_assets)}: {live_symbols}")
                        
                    # Check asset structure
                    if assets:
                        asset = assets[0]
                        required_fields = ["symbol", "name", "display", "price", "decimals", "payout", "kind", "ready"]
                        if all(field in asset for field in required_fields):
                            self.log_test("Asset structure validation", True, "All required fields present")
                        else:
                            missing = [f for f in required_fields if f not in asset]
                            self.log_test("Asset structure validation", False, f"Missing fields: {missing}")
                            
                    # Wait for live feed to seed (up to 15 seconds)
                    print("   Waiting up to 15 seconds for live feed to seed...")
                    for attempt in range(15):
                        time.sleep(1)
                        response = self.make_request("GET", "/assets")
                        if response.status_code == 200:
                            assets = response.json().get("assets", [])
                            live_assets = [a for a in assets if a.get("kind") == "live"]
                            ready_count = sum(1 for a in live_assets if a.get("ready") and a.get("price", 0) > 0)
                            
                            if ready_count == 13:
                                self.log_test("Live assets ready status", True, f"All 13 live assets ready with price > 0 after {attempt + 1}s")
                                break
                            elif attempt == 14:  # Last attempt
                                self.log_test("Live assets ready status", False, f"Only {ready_count}/13 live assets ready after 15s")
                        
                else:
                    self.log_test("Total assets count", False, f"Expected 21 assets (8 OTC + 13 LIVE), got {len(assets)}")
                    
            else:
                self.log_test("Assets endpoint", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Assets endpoint", False, f"Exception: {e}")
            
    def test_live_candles_endpoints(self):
        """Test 2-4: Live candles endpoints"""
        print("\n=== Testing Live Candles Endpoints ===")
        
        # Test BTCUSDT_LIVE candles
        try:
            response = self.make_request("GET", "/candles/BTCUSDT_LIVE", params={"interval": "5"})
            if response.status_code == 200:
                data = response.json()
                candles = data.get("candles", [])
                
                # Check response structure
                if (data.get("kind") == "live" and 
                    data.get("decimals") == 2 and 
                    data.get("payout") == 0.85):
                    
                    # Check candles structure
                    if candles and len(candles) > 0:
                        candle = candles[0]
                        required_fields = ["time", "open", "high", "low", "close"]
                        if all(field in candle for field in required_fields):
                            if (isinstance(candle["time"], int) and 
                                all(isinstance(candle[f], (int, float)) for f in ["open", "high", "low", "close"])):
                                self.log_test("BTCUSDT_LIVE candles structure", True, f"Got {len(candles)} candles with correct OHLC structure")
                                
                                # Wait 30 seconds and check for continuity
                                print("   Waiting 30 seconds to check candle continuity...")
                                time.sleep(30)
                                
                                response2 = self.make_request("GET", "/candles/BTCUSDT_LIVE", params={"interval": "5"})
                                if response2.status_code == 200:
                                    data2 = response2.json()
                                    candles2 = data2.get("candles", [])
                                    
                                    if len(candles2) >= len(candles) + 5:  # Should have at least 5 more candles
                                        # Check time deltas
                                        recent_candles = candles2[-10:]  # Last 10 candles
                                        time_deltas = []
                                        for i in range(1, len(recent_candles)):
                                            delta = recent_candles[i]["time"] - recent_candles[i-1]["time"]
                                            time_deltas.append(delta)
                                            
                                        if all(delta == 5 for delta in time_deltas):
                                            self.log_test("BTCUSDT_LIVE candle continuity", True, "5-second intervals maintained")
                                        else:
                                            self.log_test("BTCUSDT_LIVE candle continuity", False, f"Irregular intervals: {time_deltas}")
                                    else:
                                        self.log_test("BTCUSDT_LIVE candle continuity", False, f"Expected more candles after 30s: {len(candles)} -> {len(candles2)}")
                            else:
                                self.log_test("BTCUSDT_LIVE candles structure", False, "Invalid data types in candle")
                        else:
                            self.log_test("BTCUSDT_LIVE candles structure", False, f"Missing candle fields: {candle}")
                    else:
                        self.log_test("BTCUSDT_LIVE candles structure", False, "No candles returned")
                else:
                    self.log_test("BTCUSDT_LIVE candles metadata", False, f"Invalid metadata: kind={data.get('kind')}, decimals={data.get('decimals')}, payout={data.get('payout')}")
            else:
                self.log_test("BTCUSDT_LIVE candles", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("BTCUSDT_LIVE candles", False, f"Exception: {e}")
            
        # Test EURUSD_LIVE candles (forex via Yahoo fallback)
        try:
            response = self.make_request("GET", "/candles/EURUSD_LIVE", params={"interval": "5"})
            if response.status_code == 200:
                data = response.json()
                if (data.get("kind") == "live" and 
                    data.get("decimals") == 5):
                    candles = data.get("candles", [])
                    if candles:
                        self.log_test("EURUSD_LIVE candles", True, f"Got {len(candles)} forex candles, decimals=5")
                    else:
                        self.log_test("EURUSD_LIVE candles", False, "No candles returned")
                else:
                    self.log_test("EURUSD_LIVE candles", False, f"Invalid metadata: {data}")
            else:
                self.log_test("EURUSD_LIVE candles", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("EURUSD_LIVE candles", False, f"Exception: {e}")
            
        # Test XAUUSD_LIVE candles (gold via Yahoo fallback)
        try:
            response = self.make_request("GET", "/candles/XAUUSD_LIVE", params={"interval": "5"})
            if response.status_code == 200:
                data = response.json()
                if (data.get("kind") == "live" and 
                    data.get("decimals") == 3):
                    candles = data.get("candles", [])
                    if candles:
                        self.log_test("XAUUSD_LIVE candles", True, f"Got {len(candles)} gold candles, decimals=3")
                    else:
                        self.log_test("XAUUSD_LIVE candles", False, "No candles returned")
                else:
                    self.log_test("XAUUSD_LIVE candles", False, f"Invalid metadata: {data}")
            else:
                self.log_test("XAUUSD_LIVE candles", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("XAUUSD_LIVE candles", False, f"Exception: {e}")
            
        # Test OTC XAUUSD candles (regression test)
        try:
            response = self.make_request("GET", "/candles/XAUUSD", params={"interval": "5"})
            if response.status_code == 200:
                data = response.json()
                if (data.get("kind") == "otc" and 
                    data.get("decimals") == 3):
                    candles = data.get("candles", [])
                    if candles:
                        self.log_test("XAUUSD OTC candles (regression)", True, f"Got {len(candles)} OTC candles, decimals=3")
                    else:
                        self.log_test("XAUUSD OTC candles (regression)", False, "No candles returned")
                else:
                    self.log_test("XAUUSD OTC candles (regression)", False, f"Invalid metadata: {data}")
            else:
                self.log_test("XAUUSD OTC candles (regression)", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("XAUUSD OTC candles (regression)", False, f"Exception: {e}")
            
    def test_sse_streaming(self):
        """Test 6: SSE streaming endpoints"""
        print("\n=== Testing SSE Streaming ===")
        
        # Test BTCUSDT_LIVE stream
        try:
            url = f"{API_BASE}/stream/BTCUSDT_LIVE"
            print(f"   Connecting to SSE stream: {url}")
            
            response = requests.get(url, stream=True, timeout=10)
            if response.status_code == 200:
                if response.headers.get('content-type') == 'text/event-stream; charset=utf-8':
                    self.log_test("SSE Content-Type header", True, "Correct event-stream content type")
                    
                    # Read stream for 6 seconds
                    events = []
                    start_time = time.time()
                    
                    for line in response.iter_lines(decode_unicode=True):
                        if time.time() - start_time > 6:
                            break
                            
                        if line and line.startswith('data: '):
                            try:
                                data = json.loads(line[6:])  # Remove 'data: ' prefix
                                events.append(data)
                            except json.JSONDecodeError:
                                pass
                                
                    response.close()
                    
                    # Analyze events
                    snapshot_events = [e for e in events if e.get("type") == "snapshot"]
                    tick_events = [e for e in events if e.get("type") == "tick"]
                    
                    if snapshot_events:
                        snapshot = snapshot_events[0]
                        if (snapshot.get("symbol") == "BTCUSDT_LIVE" and 
                            isinstance(snapshot.get("price"), (int, float)) and
                            snapshot.get("price") > 0):
                            self.log_test("SSE snapshot event", True, f"Valid snapshot: price={snapshot['price']}")
                        else:
                            self.log_test("SSE snapshot event", False, f"Invalid snapshot: {snapshot}")
                    else:
                        self.log_test("SSE snapshot event", False, "No snapshot event received")
                        
                    if len(tick_events) >= 1:
                        tick = tick_events[0]
                        if (isinstance(tick.get("price"), (int, float)) and
                            isinstance(tick.get("t"), int)):
                            self.log_test("SSE tick events", True, f"Received {len(tick_events)} tick events")
                        else:
                            self.log_test("SSE tick events", False, f"Invalid tick format: {tick}")
                    else:
                        self.log_test("SSE tick events", False, "No tick events received in 6 seconds")
                        
                else:
                    self.log_test("SSE Content-Type header", False, f"Wrong content type: {response.headers.get('content-type')}")
            else:
                self.log_test("SSE BTCUSDT_LIVE stream", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("SSE BTCUSDT_LIVE stream", False, f"Exception: {e}")
            
        # Test OTC stream (should have faster ticks ~250ms)
        try:
            url = f"{API_BASE}/stream/XAUUSD"
            print(f"   Connecting to OTC SSE stream: {url}")
            
            response = requests.get(url, stream=True, timeout=8)
            if response.status_code == 200:
                events = []
                start_time = time.time()
                
                for line in response.iter_lines(decode_unicode=True):
                    if time.time() - start_time > 6:
                        break
                        
                    if line and line.startswith('data: '):
                        try:
                            data = json.loads(line[6:])
                            events.append(data)
                        except json.JSONDecodeError:
                            pass
                            
                response.close()
                
                tick_events = [e for e in events if e.get("type") == "tick"]
                
                # OTC should tick every ~250ms, so expect >=10 ticks in 6 seconds
                if len(tick_events) >= 10:
                    self.log_test("OTC SSE tick frequency", True, f"Received {len(tick_events)} ticks in 6s (≥250ms cadence)")
                else:
                    self.log_test("OTC SSE tick frequency", False, f"Only {len(tick_events)} ticks in 6s (expected ≥10)")
            else:
                self.log_test("OTC SSE stream", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("OTC SSE stream", False, f"Exception: {e}")
            
        # Test unknown asset (should return 404)
        try:
            response = self.make_request("GET", "/stream/NONEXISTENT")
            if response.status_code == 404:
                self.log_test("SSE unknown asset 404", True, "Correctly returned 404 for unknown asset")
            else:
                self.log_test("SSE unknown asset 404", False, f"Expected 404, got {response.status_code}")
        except Exception as e:
            self.log_test("SSE unknown asset 404", False, f"Exception: {e}")
            
    def test_live_asset_trading(self):
        """Test 8: Trading with live assets"""
        print("\n=== Testing Live Asset Trading ===")
        
        if not self.master_token:
            self.log_test("Live asset trading", False, "No master token available")
            return
            
        # Switch to demo account
        try:
            self.make_request("POST", "/auth/switch", {"account": "demo"}, token=self.master_token)
        except:
            pass
            
        # Place trade with LIVE asset
        trade_data = {
            "asset": "BTCUSDT_LIVE",
            "direction": "up",
            "amount": 10,
            "durationSec": 10
        }
        
        try:
            response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                trade = data.get("trade", {})
                
                if (trade.get("asset") == "BTCUSDT_LIVE" and 
                    trade.get("status") == "open" and
                    isinstance(trade.get("entryPrice"), (int, float)) and
                    trade.get("entryPrice") > 10000):  # BTC should be > $10k
                    self.log_test("Live asset trade placement", True, f"Trade placed with BTC price: {trade['entryPrice']}")
                    trade_id = trade.get("id")
                    
                    # Wait for resolution
                    print("   Waiting 12 seconds for trade resolution...")
                    time.sleep(12)
                    
                    # Check resolution
                    response = self.make_request("GET", "/trades", params={"status": "closed"}, token=self.master_token)
                    if response.status_code == 200:
                        trades = response.json().get("trades", [])
                        resolved_trade = None
                        for t in trades:
                            if t.get("id") == trade_id:
                                resolved_trade = t
                                break
                                
                        if resolved_trade and resolved_trade.get("status") == "closed":
                            self.log_test("Live asset trade resolution", True, f"Trade resolved: {resolved_trade['outcome']}")
                        else:
                            self.log_test("Live asset trade resolution", False, "Trade not resolved")
                else:
                    self.log_test("Live asset trade placement", False, f"Invalid trade data: {trade}")
            else:
                self.log_test("Live asset trade placement", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Live asset trade placement", False, f"Exception: {e}")
            
        # Test admin force on live asset trade
        if self.admin_token:
            try:
                # Place another trade
                response = self.make_request("POST", "/trades", {
                    "asset": "BTCUSDT_LIVE",
                    "direction": "down", 
                    "amount": 15,
                    "durationSec": 10
                }, token=self.master_token)
                
                if response.status_code == 200:
                    trade = response.json().get("trade", {})
                    trade_id = trade.get("id")
                    
                    if trade_id:
                        # Force loss as admin
                        time.sleep(1)
                        response = self.make_request("POST", f"/admin/trades/{trade_id}/force", 
                                                   {"outcome": "loss"}, token=self.admin_token)
                        if response.status_code == 200:
                            # Wait for resolution
                            time.sleep(10)
                            
                            # Check outcome
                            response = self.make_request("GET", "/trades", params={"status": "closed"}, token=self.master_token)
                            if response.status_code == 200:
                                trades = response.json().get("trades", [])
                                resolved_trade = None
                                for t in trades:
                                    if t.get("id") == trade_id:
                                        resolved_trade = t
                                        break
                                        
                                if resolved_trade and resolved_trade.get("outcome") == "loss":
                                    self.log_test("Admin force on live asset", True, "Force loss worked on live asset trade")
                                else:
                                    self.log_test("Admin force on live asset", False, f"Unexpected outcome: {resolved_trade}")
                        else:
                            self.log_test("Admin force on live asset", False, f"Force failed: {response.status_code}")
            except Exception as e:
                self.log_test("Admin force on live asset", False, f"Exception: {e}")
                
    def test_settings_regression(self):
        """Test 9: Settings unchanged (regression test)"""
        print("\n=== Testing Settings Regression ===")
        
        if not self.admin_token:
            self.log_test("Settings regression", False, "No admin token available")
            return
            
        # Test GET settings
        try:
            response = self.make_request("GET", "/admin/settings", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                settings = data.get("settings", {})
                if "winRatio" in settings and "payoutRate" in settings:
                    self.log_test("GET admin settings", True, f"Settings retrieved: {settings}")
                    
                    # Test PUT settings
                    new_settings = {"winRatio": 0.75, "payoutRate": 1.8}
                    response = self.make_request("PUT", "/admin/settings", new_settings, token=self.admin_token)
                    if response.status_code == 200:
                        updated = response.json().get("settings", {})
                        if updated.get("winRatio") == 0.75 and updated.get("payoutRate") == 1.8:
                            self.log_test("PUT admin settings", True, "Settings updated successfully")
                        else:
                            self.log_test("PUT admin settings", False, f"Settings not updated: {updated}")
                    else:
                        self.log_test("PUT admin settings", False, f"Status {response.status_code}")
                else:
                    self.log_test("GET admin settings", False, f"Missing settings fields: {settings}")
            else:
                self.log_test("GET admin settings", False, f"Status {response.status_code}")
        except Exception as e:
            self.log_test("Settings regression", False, f"Exception: {e}")
            
    def run_all_tests(self):
        """Run all test suites"""
        print(f"Starting Live Assets & SSE Streaming Testing for Quotex Clone")
        print(f"Base URL: {BASE_URL}")
        print(f"API Base: {API_BASE}")
        
        start_time = time.time()
        
        # Setup authentication first
        if not self.setup_auth():
            print("❌ Authentication setup failed - aborting tests")
            return False
            
        # Run test suites in order
        self.test_live_assets_endpoint()
        self.test_live_candles_endpoints()
        self.test_sse_streaming()
        self.test_live_asset_trading()
        self.test_settings_regression()
        
        # Summary
        end_time = time.time()
        duration = end_time - start_time
        
        print(f"\n=== TEST SUMMARY ===")
        print(f"Total tests run: {len(self.test_results)}")
        print(f"Duration: {duration:.1f} seconds")
        
        passed = sum(1 for r in self.test_results if r["success"])
        failed = len(self.test_results) - passed
        
        print(f"✅ Passed: {passed}")
        print(f"❌ Failed: {failed}")
        
        if failed > 0:
            print(f"\nFailed tests:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  - {result['test']}: {result['details']}")
                    
        return failed == 0

if __name__ == "__main__":
    tester = QuotexLiveTester()
    success = tester.run_all_tests()
    exit(0 if success else 1)