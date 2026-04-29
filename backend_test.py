#!/usr/bin/env python3
"""
Comprehensive backend testing for Quotex Clone
Tests all API endpoints end-to-end as specified in the review request
"""

import requests
import json
import time
import os
from typing import Dict, Any, Optional

# Get base URL from environment
BASE_URL = os.getenv('NEXT_PUBLIC_BASE_URL', 'https://fintech-trading-lab.preview.emergentagent.com')
API_BASE = f"{BASE_URL}/api"

# Pre-seeded user credentials
ADMIN_CREDS = {"email": "admin@trading.com", "password": "password"}
MASTER_CREDS = {"email": "masteruser@trading.com", "password": "password"}

class QuotexTester:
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
                    token: str = None, params: Dict = None) -> requests.Response:
        """Make HTTP request with proper headers"""
        url = f"{API_BASE}/{endpoint.lstrip('/')}"
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
            
        try:
            if method.upper() == "GET":
                response = requests.get(url, headers=headers, params=params, timeout=10)
            elif method.upper() == "POST":
                response = requests.post(url, headers=headers, json=data, timeout=10)
            elif method.upper() == "PUT":
                response = requests.put(url, headers=headers, json=data, timeout=10)
            elif method.upper() == "PATCH":
                response = requests.patch(url, headers=headers, json=data, timeout=10)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            print(f"   {method} {url} -> {response.status_code}")
            return response
        except Exception as e:
            print(f"   Request failed: {e}")
            raise
            
    def test_auth_flow(self):
        """Test 1: Authentication flow"""
        print("\n=== Testing Auth Flow ===")
        
        # Test admin login
        try:
            response = self.make_request("POST", "/auth/login", ADMIN_CREDS)
            if response.status_code == 200:
                data = response.json()
                if "token" in data and "user" in data:
                    user = data["user"]
                    if (user.get("role") == "admin" and 
                        user.get("demoBalance") >= 0 and  # Allow any balance (may have previous trades)
                        user.get("liveBalance") >= 0 and 
                        user.get("activeAccount") in ["demo", "live"]):  # Allow any active account
                        self.admin_token = data["token"]
                        self.log_test("Admin login", True, f"Admin user: {user['email']}")
                    else:
                        self.log_test("Admin login", False, f"Invalid user data: {user}")
                else:
                    self.log_test("Admin login", False, f"Missing token/user in response: {data}")
            else:
                self.log_test("Admin login", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin login", False, f"Exception: {e}")
            
        # Test master user login
        try:
            response = self.make_request("POST", "/auth/login", MASTER_CREDS)
            if response.status_code == 200:
                data = response.json()
                if "token" in data and "user" in data:
                    user = data["user"]
                    if (user.get("role") == "user" and 
                        user.get("demoBalance") >= 0 and  # Allow any balance (may have previous trades)
                        user.get("liveBalance") >= 0 and 
                        user.get("activeAccount") in ["demo", "live"]):  # Allow any active account
                        self.master_token = data["token"]
                        self.log_test("Master user login", True, f"Master user: {user['email']}")
                    else:
                        self.log_test("Master user login", False, f"Invalid user data: {user}")
                else:
                    self.log_test("Master user login", False, f"Missing token/user in response: {data}")
            else:
                self.log_test("Master user login", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Master user login", False, f"Exception: {e}")
            
        # Test /auth/me with admin token
        if self.admin_token:
            try:
                response = self.make_request("GET", "/auth/me", token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    user = data.get("user", {})
                    if user.get("email") == "admin@trading.com" and user.get("role") == "admin":
                        self.log_test("Auth /me endpoint", True, "Admin user verified")
                    else:
                        self.log_test("Auth /me endpoint", False, f"Wrong user data: {user}")
                else:
                    self.log_test("Auth /me endpoint", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Auth /me endpoint", False, f"Exception: {e}")
                
        # Test signup with new user
        new_user_email = f"testuser_{int(time.time())}@example.com"
        try:
            response = self.make_request("POST", "/auth/signup", {
                "email": new_user_email,
                "password": "testpass123",
                "name": "Test User"
            })
            if response.status_code == 200:
                data = response.json()
                user = data.get("user", {})
                if (user.get("email") == new_user_email and 
                    user.get("demoBalance") == 10000 and 
                    "token" in data):
                    self.log_test("New user signup", True, f"Created user: {new_user_email}")
                else:
                    self.log_test("New user signup", False, f"Invalid signup response: {data}")
            else:
                self.log_test("New user signup", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("New user signup", False, f"Exception: {e}")
            
        # Test duplicate signup
        try:
            response = self.make_request("POST", "/auth/signup", {
                "email": new_user_email,
                "password": "testpass123"
            })
            if response.status_code == 400:
                data = response.json()
                if "already exists" in data.get("error", "").lower():
                    self.log_test("Duplicate signup prevention", True, "Correctly rejected duplicate")
                else:
                    self.log_test("Duplicate signup prevention", False, f"Wrong error message: {data}")
            else:
                self.log_test("Duplicate signup prevention", False, f"Expected 400, got {response.status_code}")
        except Exception as e:
            self.log_test("Duplicate signup prevention", False, f"Exception: {e}")
            
        # Test account switching
        if self.master_token:
            try:
                response = self.make_request("POST", "/auth/switch", 
                                           {"account": "live"}, token=self.master_token)
                if response.status_code == 200:
                    data = response.json()
                    user = data.get("user", {})
                    if user.get("activeAccount") == "live":
                        self.log_test("Account switching", True, "Switched to live account")
                    else:
                        self.log_test("Account switching", False, f"Account not switched: {user}")
                else:
                    self.log_test("Account switching", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Account switching", False, f"Exception: {e}")
                
        # Test demo reset
        if self.master_token:
            try:
                response = self.make_request("POST", "/auth/reset-demo", token=self.master_token)
                if response.status_code == 200:
                    data = response.json()
                    user = data.get("user", {})
                    if user.get("demoBalance") == 10000:
                        self.log_test("Demo balance reset", True, "Demo balance reset to 10000")
                    else:
                        self.log_test("Demo balance reset", False, f"Balance not reset: {user}")
                else:
                    self.log_test("Demo balance reset", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Demo balance reset", False, f"Exception: {e}")
                
    def test_market_data(self):
        """Test 2: Market data endpoints"""
        print("\n=== Testing Market Data ===")
        
        # Test /assets endpoint
        try:
            response = self.make_request("GET", "/assets")
            if response.status_code == 200:
                data = response.json()
                assets = data.get("assets", [])
                expected_symbols = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDJPY", "BTCUSD", "ETHUSD", "AAPL"]
                
                if len(assets) >= 8:  # Allow more assets (including live assets)
                    # Check for core OTC assets
                    symbols_found = [a.get("symbol") for a in assets]
                    core_symbols = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY"]
                    if all(sym in symbols_found for sym in core_symbols):
                        # Check asset structure
                        asset = assets[0]
                        if all(key in asset for key in ["symbol", "name", "price", "decimals", "payout"]):
                            self.log_test("Assets endpoint", True, f"Found {len(assets)} assets with correct structure")
                        else:
                            self.log_test("Assets endpoint", False, f"Missing asset fields: {asset}")
                    else:
                        self.log_test("Assets endpoint", False, f"Missing core symbols. Found: {symbols_found}")
                else:
                    self.log_test("Assets endpoint", False, f"Expected >=8 assets, got {len(assets)}")
            else:
                self.log_test("Assets endpoint", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Assets endpoint", False, f"Exception: {e}")
            
        # Test price endpoint for XAUUSD
        try:
            response = self.make_request("GET", "/price/XAUUSD")
            if response.status_code == 200:
                data = response.json()
                required_fields = ["symbol", "price", "decimals", "payout", "t"]
                if all(field in data for field in required_fields):
                    if data["symbol"] == "XAUUSD" and isinstance(data["price"], (int, float)):
                        self.log_test("Price endpoint", True, f"XAUUSD price: {data['price']}")
                        self.initial_xauusd_price = data["price"]
                    else:
                        self.log_test("Price endpoint", False, f"Invalid price data: {data}")
                else:
                    self.log_test("Price endpoint", False, f"Missing fields in response: {data}")
            else:
                self.log_test("Price endpoint", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Price endpoint", False, f"Exception: {e}")
            
        # Test candles endpoint
        try:
            response = self.make_request("GET", "/candles/XAUUSD", params={"interval": "5"})
            if response.status_code == 200:
                data = response.json()
                candles = data.get("candles", [])
                if len(candles) >= 80:
                    candle = candles[0]
                    required_fields = ["time", "open", "high", "low", "close"]
                    if all(field in candle for field in required_fields):
                        if all(isinstance(candle[field], (int, float)) for field in required_fields):
                            self.log_test("Candles endpoint", True, f"Got {len(candles)} candles with correct structure")
                        else:
                            self.log_test("Candles endpoint", False, f"Invalid candle data types: {candle}")
                    else:
                        self.log_test("Candles endpoint", False, f"Missing candle fields: {candle}")
                else:
                    self.log_test("Candles endpoint", False, f"Expected >=80 candles, got {len(candles)}")
            else:
                self.log_test("Candles endpoint", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Candles endpoint", False, f"Exception: {e}")
            
        # Test price changes (engine ticks live)
        try:
            time.sleep(1.5)  # Wait for price to tick
            response = self.make_request("GET", "/price/XAUUSD")
            if response.status_code == 200:
                data = response.json()
                new_price = data.get("price")
                if hasattr(self, 'initial_xauusd_price') and new_price != self.initial_xauusd_price:
                    self.log_test("Live price ticking", True, f"Price changed from {self.initial_xauusd_price} to {new_price}")
                else:
                    self.log_test("Live price ticking", False, f"Price didn't change: {new_price}")
            else:
                self.log_test("Live price ticking", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Live price ticking", False, f"Exception: {e}")
            
    def test_trades_flow(self):
        """Test 3: Trades core flow"""
        print("\n=== Testing Trades Flow ===")
        
        if not self.master_token:
            self.log_test("Trades flow", False, "No master token available")
            return
            
        # Switch back to demo account for testing
        try:
            self.make_request("POST", "/auth/switch", {"account": "demo"}, token=self.master_token)
        except:
            pass
            
        # Place a trade
        trade_data = {
            "asset": "XAUUSD",
            "direction": "up",
            "amount": 50,
            "durationSec": 5
        }
        
        try:
            response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                trade = data.get("trade", {})
                user = data.get("user", {})
                
                if (trade.get("status") == "open" and 
                    trade.get("asset") == "XAUUSD" and 
                    trade.get("direction") == "up" and 
                    trade.get("amount") == 50 and
                    user.get("demoBalance") == 9950):  # 10000 - 50
                    self.log_test("Place trade", True, f"Trade placed: {trade['id']}")
                    self.test_trade_id = trade["id"]
                else:
                    self.log_test("Place trade", False, f"Invalid trade response: {data}")
            else:
                self.log_test("Place trade", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Place trade", False, f"Exception: {e}")
            
        # Check open trades
        try:
            response = self.make_request("GET", "/trades", params={"status": "open"}, token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                trades = data.get("trades", [])
                if len(trades) > 0 and any(t.get("id") == getattr(self, 'test_trade_id', None) for t in trades):
                    self.log_test("Get open trades", True, f"Found {len(trades)} open trades")
                else:
                    self.log_test("Get open trades", False, f"Trade not found in open trades: {trades}")
            else:
                self.log_test("Get open trades", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Get open trades", False, f"Exception: {e}")
            
        # Wait for trade to expire and resolve
        print("   Waiting 7 seconds for trade to expire...")
        time.sleep(7)
        
        # Check closed trades
        try:
            response = self.make_request("GET", "/trades", params={"status": "closed"}, token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                trades = data.get("trades", [])
                resolved_trade = None
                for trade in trades:
                    if trade.get("id") == getattr(self, 'test_trade_id', None):
                        resolved_trade = trade
                        break
                        
                if resolved_trade:
                    required_fields = ["status", "outcome", "closePrice", "payout", "pnl", "resolvedAt"]
                    if all(field in resolved_trade for field in required_fields):
                        if (resolved_trade["status"] == "closed" and 
                            resolved_trade["outcome"] in ["win", "loss"]):
                            self.log_test("Trade resolution", True, 
                                        f"Trade resolved: {resolved_trade['outcome']}, PnL: {resolved_trade['pnl']}")
                        else:
                            self.log_test("Trade resolution", False, f"Invalid resolution: {resolved_trade}")
                    else:
                        self.log_test("Trade resolution", False, f"Missing resolution fields: {resolved_trade}")
                else:
                    self.log_test("Trade resolution", False, "Trade not found in closed trades")
            else:
                self.log_test("Trade resolution", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Trade resolution", False, f"Exception: {e}")
            
        # Test house edge by placing multiple trades
        print("   Testing house edge with 5 trades...")
        wins = 0
        losses = 0
        
        for i in range(5):
            try:
                trade_data = {
                    "asset": "XAUUSD",
                    "direction": "up" if i % 2 == 0 else "down",
                    "amount": 10,
                    "durationSec": 5
                }
                response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
                if response.status_code == 200:
                    time.sleep(6)  # Wait for resolution
                    # Check outcome
                    response = self.make_request("GET", "/trades", params={"status": "closed"}, token=self.master_token)
                    if response.status_code == 200:
                        trades = response.json().get("trades", [])
                        if trades:
                            latest_trade = trades[0]  # Most recent
                            if latest_trade.get("outcome") == "win":
                                wins += 1
                            elif latest_trade.get("outcome") == "loss":
                                losses += 1
            except Exception as e:
                print(f"   Trade {i+1} failed: {e}")
                
        if wins + losses >= 3:  # At least 3 trades completed
            if losses > wins:  # House edge should make losses more common
                self.log_test("House edge verification", True, f"Wins: {wins}, Losses: {losses} (house edge working)")
            else:
                self.log_test("House edge verification", False, f"Wins: {wins}, Losses: {losses} (unexpected)")
        else:
            self.log_test("House edge verification", False, f"Not enough trades completed: {wins + losses}")
            
        # Test insufficient balance
        try:
            response = self.make_request("GET", "/auth/me", token=self.master_token)
            if response.status_code == 200:
                current_balance = response.json().get("user", {}).get("demoBalance", 0)
                
                # Try to place trade for more than balance
                trade_data = {
                    "asset": "XAUUSD",
                    "direction": "up",
                    "amount": current_balance + 100,
                    "durationSec": 5
                }
                response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
                if response.status_code == 400:
                    error_msg = response.json().get("error", "").lower()
                    if "insufficient" in error_msg and "balance" in error_msg:
                        self.log_test("Insufficient balance check", True, "Correctly rejected insufficient balance")
                    else:
                        self.log_test("Insufficient balance check", False, f"Wrong error message: {error_msg}")
                else:
                    self.log_test("Insufficient balance check", False, f"Expected 400, got {response.status_code}")
        except Exception as e:
            self.log_test("Insufficient balance check", False, f"Exception: {e}")
            
    def test_admin_force_outcomes(self):
        """Test 4: Admin force win/loss"""
        print("\n=== Testing Admin Force Outcomes ===")
        
        if not self.admin_token or not self.master_token:
            self.log_test("Admin force outcomes", False, "Missing required tokens")
            return
            
        # Place a trade as master user with longer duration
        trade_data = {
            "asset": "XAUUSD",
            "direction": "up",
            "amount": 25,
            "durationSec": 8
        }
        
        try:
            response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
            if response.status_code == 200:
                trade = response.json().get("trade", {})
                trade_id = trade.get("id")
                
                if trade_id:
                    # Immediately force win as admin
                    time.sleep(1)  # Small delay
                    response = self.make_request("POST", f"/admin/trades/{trade_id}/force", 
                                               {"outcome": "win"}, token=self.admin_token)
                    if response.status_code == 200:
                        forced_trade = response.json().get("trade", {})
                        if forced_trade.get("forceOutcome") == "win":
                            self.log_test("Admin force win", True, f"Trade {trade_id} forced to win")
                            
                            # Wait for expiration
                            print("   Waiting for trade expiration...")
                            time.sleep(8)
                            
                            # Check final outcome
                            response = self.make_request("GET", "/trades", params={"status": "closed"}, 
                                                       token=self.master_token)
                            if response.status_code == 200:
                                trades = response.json().get("trades", [])
                                resolved_trade = None
                                for t in trades:
                                    if t.get("id") == trade_id:
                                        resolved_trade = t
                                        break
                                        
                                if resolved_trade and resolved_trade.get("outcome") == "win" and resolved_trade.get("pnl", 0) > 0:
                                    self.log_test("Admin force win verification", True, 
                                                f"Trade outcome: {resolved_trade['outcome']}, PnL: {resolved_trade['pnl']}")
                                else:
                                    self.log_test("Admin force win verification", False, 
                                                f"Unexpected outcome: {resolved_trade}")
                        else:
                            self.log_test("Admin force win", False, f"Force outcome not set: {forced_trade}")
                    else:
                        self.log_test("Admin force win", False, f"Status {response.status_code}: {response.text}")
                else:
                    self.log_test("Admin force win", False, "No trade ID returned")
            else:
                self.log_test("Admin force win", False, f"Failed to place trade: {response.status_code}")
        except Exception as e:
            self.log_test("Admin force win", False, f"Exception: {e}")
            
        # Test force loss
        try:
            trade_data = {
                "asset": "XAUUSD",
                "direction": "down",
                "amount": 25,
                "durationSec": 8
            }
            response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
            if response.status_code == 200:
                trade = response.json().get("trade", {})
                trade_id = trade.get("id")
                
                if trade_id:
                    time.sleep(1)
                    response = self.make_request("POST", f"/admin/trades/{trade_id}/force", 
                                               {"outcome": "loss"}, token=self.admin_token)
                    if response.status_code == 200:
                        self.log_test("Admin force loss", True, f"Trade {trade_id} forced to loss")
                        
                        # Wait and verify
                        time.sleep(8)
                        response = self.make_request("GET", "/trades", params={"status": "closed"}, 
                                                   token=self.master_token)
                        if response.status_code == 200:
                            trades = response.json().get("trades", [])
                            resolved_trade = None
                            for t in trades:
                                if t.get("id") == trade_id:
                                    resolved_trade = t
                                    break
                                    
                            if resolved_trade and resolved_trade.get("outcome") == "loss" and resolved_trade.get("pnl", 0) < 0:
                                self.log_test("Admin force loss verification", True, 
                                            f"Trade outcome: {resolved_trade['outcome']}, PnL: {resolved_trade['pnl']}")
                            else:
                                self.log_test("Admin force loss verification", False, 
                                            f"Unexpected outcome: {resolved_trade}")
                    else:
                        self.log_test("Admin force loss", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin force loss", False, f"Exception: {e}")
            
        # Test non-admin access
        try:
            response = self.make_request("POST", "/admin/trades/fake-id/force", 
                                       {"outcome": "win"}, token=self.master_token)
            if response.status_code == 403:
                self.log_test("Non-admin access prevention", True, "Correctly rejected non-admin access")
            else:
                self.log_test("Non-admin access prevention", False, f"Expected 403, got {response.status_code}")
        except Exception as e:
            self.log_test("Non-admin access prevention", False, f"Exception: {e}")
            
    def test_support_tickets(self):
        """Test 5: Support Ticketing System"""
        print("\n=== Testing Support Ticketing System ===")
        
        if not self.admin_token or not self.master_token:
            self.log_test("Support tickets", False, "Missing required tokens")
            return
            
        # Test 1: User creates ticket
        ticket_data = {
            "subject": "Deposit issue",
            "message": "I paid but balance not updated"
        }
        
        try:
            response = self.make_request("POST", "/support/tickets", ticket_data, token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                ticket = data.get("ticket", {})
                
                required_fields = ["id", "userId", "userEmail", "subject", "status", "unreadForAdmin", "unreadForUser", "messages"]
                if all(field in ticket for field in required_fields):
                    if (ticket.get("status") == "open" and 
                        ticket.get("unreadForAdmin") == 1 and 
                        ticket.get("unreadForUser") == 0 and
                        len(ticket.get("messages", [])) == 1 and
                        ticket["messages"][0].get("sender") == "user"):
                        self.log_test("User create ticket", True, f"Ticket created: {ticket['id']}")
                        self.test_ticket_id = ticket["id"]
                    else:
                        self.log_test("User create ticket", False, f"Invalid ticket structure: {ticket}")
                else:
                    self.log_test("User create ticket", False, f"Missing ticket fields: {ticket}")
            else:
                self.log_test("User create ticket", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("User create ticket", False, f"Exception: {e}")
            
        # Test 2: User lists own tickets
        try:
            response = self.make_request("GET", "/support/tickets", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                tickets = data.get("tickets", [])
                if len(tickets) > 0:
                    found_ticket = any(t.get("id") == getattr(self, 'test_ticket_id', None) for t in tickets)
                    if found_ticket and "messages" not in tickets[0]:  # Should not include messages
                        self.log_test("User list tickets", True, f"Found {len(tickets)} tickets without messages")
                    else:
                        self.log_test("User list tickets", False, f"Ticket not found or includes messages: {tickets}")
                else:
                    self.log_test("User list tickets", False, "No tickets found")
            else:
                self.log_test("User list tickets", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("User list tickets", False, f"Exception: {e}")
            
        # Test 3: User checks unread count (should be 0 initially)
        try:
            response = self.make_request("GET", "/support/unread", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread == 0:
                    self.log_test("User unread count", True, f"Unread count: {unread}")
                else:
                    self.log_test("User unread count", False, f"Expected 0, got {unread}")
            else:
                self.log_test("User unread count", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("User unread count", False, f"Exception: {e}")
            
        # Test 4: Admin lists all tickets
        try:
            response = self.make_request("GET", "/admin/support/tickets", params={"status": "open"}, token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                tickets = data.get("tickets", [])
                found_ticket = any(t.get("id") == getattr(self, 'test_ticket_id', None) for t in tickets)
                if found_ticket:
                    self.log_test("Admin list tickets", True, f"Admin sees {len(tickets)} open tickets")
                else:
                    self.log_test("Admin list tickets", False, f"Ticket not found in admin list: {tickets}")
            else:
                self.log_test("Admin list tickets", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin list tickets", False, f"Exception: {e}")
            
        # Test 5: Admin checks unread count
        try:
            response = self.make_request("GET", "/admin/support/unread", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread >= 1:
                    self.log_test("Admin unread count", True, f"Admin unread count: {unread}")
                else:
                    self.log_test("Admin unread count", False, f"Expected >=1, got {unread}")
            else:
                self.log_test("Admin unread count", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin unread count", False, f"Exception: {e}")
            
        # Test 6: Admin views ticket (should reset unreadForAdmin)
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("GET", f"/support/tickets/{self.test_ticket_id}", token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("unreadForAdmin") == 0:
                        self.log_test("Admin view ticket", True, "Admin view resets unreadForAdmin to 0")
                    else:
                        self.log_test("Admin view ticket", False, f"unreadForAdmin not reset: {ticket.get('unreadForAdmin')}")
                else:
                    self.log_test("Admin view ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Admin view ticket", False, f"Exception: {e}")
                
        # Test 7: Admin posts reply
        if hasattr(self, 'test_ticket_id'):
            try:
                reply_data = {"text": "We're looking into it"}
                response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                           reply_data, token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    messages = ticket.get("messages", [])
                    if (len(messages) == 2 and 
                        messages[-1].get("sender") == "admin" and
                        ticket.get("unreadForUser") >= 1):
                        self.log_test("Admin post reply", True, "Admin reply posted, unreadForUser incremented")
                    else:
                        self.log_test("Admin post reply", False, f"Invalid reply structure: {ticket}")
                else:
                    self.log_test("Admin post reply", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Admin post reply", False, f"Exception: {e}")
                
        # Test 8: User checks unread count (should be >=1 now)
        try:
            response = self.make_request("GET", "/support/unread", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread >= 1:
                    self.log_test("User unread after admin reply", True, f"User unread count: {unread}")
                else:
                    self.log_test("User unread after admin reply", False, f"Expected >=1, got {unread}")
            else:
                self.log_test("User unread after admin reply", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("User unread after admin reply", False, f"Exception: {e}")
            
        # Test 9: User fetches ticket (should reset unreadForUser)
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("GET", f"/support/tickets/{self.test_ticket_id}", token=self.master_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    messages = ticket.get("messages", [])
                    if (ticket.get("unreadForUser") == 0 and 
                        len(messages) == 2 and
                        messages[0].get("sender") == "user" and
                        messages[1].get("sender") == "admin"):
                        self.log_test("User fetch ticket", True, "User view resets unreadForUser, 2 messages found")
                    else:
                        self.log_test("User fetch ticket", False, f"Invalid ticket state: {ticket}")
                else:
                    self.log_test("User fetch ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("User fetch ticket", False, f"Exception: {e}")
                
        # Test 10: User posts follow-up
        if hasattr(self, 'test_ticket_id'):
            try:
                followup_data = {"text": "Thanks"}
                response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                           followup_data, token=self.master_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    messages = ticket.get("messages", [])
                    if (len(messages) == 3 and 
                        messages[-1].get("sender") == "user" and
                        ticket.get("unreadForAdmin") >= 1):
                        self.log_test("User post followup", True, "User followup posted, unreadForAdmin incremented")
                    else:
                        self.log_test("User post followup", False, f"Invalid followup structure: {ticket}")
                else:
                    self.log_test("User post followup", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("User post followup", False, f"Exception: {e}")
                
        # Test 11: Admin closes ticket
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("PATCH", f"/admin/support/tickets/{self.test_ticket_id}", 
                                           {"status": "closed"}, token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("status") == "closed":
                        self.log_test("Admin close ticket", True, "Ticket closed successfully")
                    else:
                        self.log_test("Admin close ticket", False, f"Ticket not closed: {ticket}")
                else:
                    self.log_test("Admin close ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Admin close ticket", False, f"Exception: {e}")
                
        # Test 12: User tries to post message on closed ticket (should fail)
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                           {"text": "Can't post this"}, token=self.master_token)
                if response.status_code == 400:
                    error_msg = response.json().get("error", "").lower()
                    if "closed" in error_msg:
                        self.log_test("Post to closed ticket", True, "Correctly rejected post to closed ticket")
                    else:
                        self.log_test("Post to closed ticket", False, f"Wrong error message: {error_msg}")
                else:
                    self.log_test("Post to closed ticket", False, f"Expected 400, got {response.status_code}")
            except Exception as e:
                self.log_test("Post to closed ticket", False, f"Exception: {e}")
                
        # Test 13: Admin reopens ticket
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("PATCH", f"/admin/support/tickets/{self.test_ticket_id}", 
                                           {"status": "open"}, token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("status") == "open":
                        self.log_test("Admin reopen ticket", True, "Ticket reopened successfully")
                        
                        # Test that posting works again
                        response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                                   {"text": "Now I can post again"}, token=self.master_token)
                        if response.status_code == 200:
                            self.log_test("Post to reopened ticket", True, "Can post to reopened ticket")
                        else:
                            self.log_test("Post to reopened ticket", False, f"Can't post to reopened ticket: {response.status_code}")
                    else:
                        self.log_test("Admin reopen ticket", False, f"Ticket not reopened: {ticket}")
                else:
                    self.log_test("Admin reopen ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("Admin reopen ticket", False, f"Exception: {e}")
                
        # Test validation rules
        # Test missing subject/message
        try:
            response = self.make_request("POST", "/support/tickets", {"subject": ""}, token=self.master_token)
            if response.status_code == 400:
                self.log_test("Validation - missing fields", True, "Correctly rejected empty subject/message")
            else:
                self.log_test("Validation - missing fields", False, f"Expected 400, got {response.status_code}")
        except Exception as e:
            self.log_test("Validation - missing fields", False, f"Exception: {e}")
            
        # Test empty message text
        if hasattr(self, 'test_ticket_id'):
            try:
                response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                           {"text": ""}, token=self.master_token)
                if response.status_code == 400:
                    self.log_test("Validation - empty message", True, "Correctly rejected empty message")
                else:
                    self.log_test("Validation - empty message", False, f"Expected 400, got {response.status_code}")
            except Exception as e:
                self.log_test("Validation - empty message", False, f"Exception: {e}")
                
        # Test unauthorized access
        try:
            response = self.make_request("POST", "/support/tickets", ticket_data)  # No token
            if response.status_code == 401:
                self.log_test("Validation - unauthorized", True, "Correctly rejected unauthorized access")
            else:
                self.log_test("Validation - unauthorized", False, f"Expected 401, got {response.status_code}")
        except Exception as e:
            self.log_test("Validation - unauthorized", False, f"Exception: {e}")
            
        # Test non-admin accessing admin endpoints
        try:
            response = self.make_request("GET", "/admin/support/tickets", token=self.master_token)
            if response.status_code == 403:
                self.log_test("Validation - non-admin access", True, "Correctly rejected non-admin access")
            else:
                self.log_test("Validation - non-admin access", False, f"Expected 403, got {response.status_code}")
        except Exception as e:
            self.log_test("Validation - non-admin access", False, f"Exception: {e}")

    def test_admin_settings_and_stats(self):
        """Test 6: Admin settings and stats"""
        print("\n=== Testing Admin Settings and Stats ===")
        
        if not self.admin_token:
            self.log_test("Admin settings", False, "No admin token available")
            return
            
        # Test get settings
        try:
            response = self.make_request("GET", "/admin/settings", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                settings = data.get("settings", {})
                if "winRatio" in settings and "payoutRate" in settings:
                    self.log_test("Get admin settings", True, f"Settings: {settings}")
                    self.original_settings = settings
                else:
                    self.log_test("Get admin settings", False, f"Missing settings fields: {settings}")
            else:
                self.log_test("Get admin settings", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Get admin settings", False, f"Exception: {e}")
            
        # Test update settings
        try:
            new_settings = {"winRatio": 0.9, "payoutRate": 2.0}
            response = self.make_request("PUT", "/admin/settings", new_settings, token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                settings = data.get("settings", {})
                if settings.get("winRatio") == 0.9 and settings.get("payoutRate") == 2.0:
                    self.log_test("Update admin settings", True, f"Settings updated: {settings}")
                else:
                    self.log_test("Update admin settings", False, f"Settings not updated correctly: {settings}")
            else:
                self.log_test("Update admin settings", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Update admin settings", False, f"Exception: {e}")
            
        # Test high win ratio effect (place a few trades)
        if self.master_token:
            print("   Testing high win ratio effect...")
            wins = 0
            total = 3
            
            for i in range(total):
                try:
                    trade_data = {
                        "asset": "XAUUSD",
                        "direction": "up",
                        "amount": 10,
                        "durationSec": 5
                    }
                    response = self.make_request("POST", "/trades", trade_data, token=self.master_token)
                    if response.status_code == 200:
                        time.sleep(6)
                        response = self.make_request("GET", "/trades", params={"status": "closed"}, 
                                                   token=self.master_token)
                        if response.status_code == 200:
                            trades = response.json().get("trades", [])
                            if trades and trades[0].get("outcome") == "win":
                                wins += 1
                except Exception as e:
                    print(f"   Trade {i+1} failed: {e}")
                    
            if wins >= 2:  # With 90% win ratio, should get more wins
                self.log_test("High win ratio effect", True, f"Wins: {wins}/{total} with 90% win ratio")
            else:
                self.log_test("High win ratio effect", False, f"Wins: {wins}/{total} (expected more wins)")
                
        # Restore original settings
        if hasattr(self, 'original_settings'):
            try:
                self.make_request("PUT", "/admin/settings", self.original_settings, token=self.admin_token)
                self.log_test("Restore original settings", True, "Settings restored")
            except Exception as e:
                self.log_test("Restore original settings", False, f"Exception: {e}")
                
        # Test admin stats
        try:
            response = self.make_request("GET", "/admin/stats", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                required_fields = ["totalUsers", "openTrades", "closedTrades", "wins", "losses"]
                if all(field in data for field in required_fields):
                    if all(isinstance(data[field], int) for field in required_fields):
                        self.log_test("Admin stats", True, f"Stats: {data}")
                    else:
                        self.log_test("Admin stats", False, f"Non-integer stats: {data}")
                else:
                    self.log_test("Admin stats", False, f"Missing stats fields: {data}")
            else:
                self.log_test("Admin stats", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin stats", False, f"Exception: {e}")
            
        # Test admin users
        try:
            response = self.make_request("GET", "/admin/users", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                users = data.get("users", [])
                if len(users) >= 2:  # At least admin and master user
                    user = users[0]
                    if "passwordHash" not in user:  # Should be excluded
                        self.log_test("Admin users", True, f"Found {len(users)} users without password hashes")
                    else:
                        self.log_test("Admin users", False, "Password hash not excluded from user data")
                else:
                    self.log_test("Admin users", False, f"Expected >=2 users, got {len(users)}")
            else:
                self.log_test("Admin users", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin users", False, f"Exception: {e}")
            
        # Test balance adjustment
        try:
            # Get a user ID first
            response = self.make_request("GET", "/admin/users", token=self.admin_token)
            if response.status_code == 200:
                users = response.json().get("users", [])
                master_user = None
                for user in users:
                    if user.get("email") == "masteruser@trading.com":
                        master_user = user
                        break
                        
                if master_user:
                    user_id = master_user["id"]
                    original_live_balance = master_user.get("liveBalance", 0)
                    
                    # Add $500 to live balance
                    response = self.make_request("POST", f"/admin/users/{user_id}/balance", 
                                               {"account": "live", "delta": 500}, token=self.admin_token)
                    if response.status_code == 200:
                        data = response.json()
                        user = data.get("user", {})
                        new_balance = user.get("liveBalance", 0)
                        if new_balance == original_live_balance + 500:
                            self.log_test("Admin balance adjustment", True, 
                                        f"Live balance increased by $500: {original_live_balance} -> {new_balance}")
                        else:
                            self.log_test("Admin balance adjustment", False, 
                                        f"Balance not adjusted correctly: {original_live_balance} -> {new_balance}")
                    else:
                        self.log_test("Admin balance adjustment", False, f"Status {response.status_code}: {response.text}")
                else:
                    self.log_test("Admin balance adjustment", False, "Master user not found")
        except Exception as e:
            self.log_test("Admin balance adjustment", False, f"Exception: {e}")
            
    def run_all_tests(self):
        """Run all test suites"""
        print(f"Starting comprehensive backend testing for Quotex Clone")
        print(f"Base URL: {BASE_URL}")
        print(f"API Base: {API_BASE}")
        
        start_time = time.time()
        
        # Run test suites in order
        self.test_auth_flow()
        self.test_market_data()
        self.test_trades_flow()
        self.test_admin_force_outcomes()
        self.test_support_tickets()
        self.test_admin_settings_and_stats()
        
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
    tester = QuotexTester()
    success = tester.run_all_tests()
    exit(0 if success else 1)