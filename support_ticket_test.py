#!/usr/bin/env python3
"""
Support Ticket System Testing
Tests all support ticket endpoints as specified in the review request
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

class SupportTicketTester:
    def __init__(self):
        self.admin_token = None
        self.master_token = None
        self.test_results = []
        self.test_ticket_id = None
        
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
            
    def setup_auth(self):
        """Setup authentication tokens"""
        print("=== Setting up authentication ===")
        
        # Admin login
        try:
            response = self.make_request("POST", "/auth/login", ADMIN_CREDS)
            if response.status_code == 200:
                data = response.json()
                if "token" in data and data.get("user", {}).get("role") == "admin":
                    self.admin_token = data["token"]
                    self.log_test("Admin login", True, f"Admin: {data['user']['email']}")
                else:
                    self.log_test("Admin login", False, f"Invalid response: {data}")
            else:
                self.log_test("Admin login", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Admin login", False, f"Exception: {e}")
            
        # Master user login
        try:
            response = self.make_request("POST", "/auth/login", MASTER_CREDS)
            if response.status_code == 200:
                data = response.json()
                if "token" in data and data.get("user", {}).get("role") == "user":
                    self.master_token = data["token"]
                    self.log_test("Master user login", True, f"User: {data['user']['email']}")
                else:
                    self.log_test("Master user login", False, f"Invalid response: {data}")
            else:
                self.log_test("Master user login", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("Master user login", False, f"Exception: {e}")
            
    def test_support_tickets(self):
        """Test Support Ticketing System following the exact sequence from review request"""
        print("\n=== Testing Support Ticketing System ===")
        
        if not self.admin_token or not self.master_token:
            self.log_test("Support tickets", False, "Missing required tokens")
            return
            
        # a) User creates ticket with subject="Deposit issue" message="I paid but balance not updated"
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
                        self.log_test("a) User creates ticket", True, f"Ticket created: {ticket['id']}")
                        self.test_ticket_id = ticket["id"]
                    else:
                        self.log_test("a) User creates ticket", False, f"Invalid ticket structure: {ticket}")
                else:
                    self.log_test("a) User creates ticket", False, f"Missing ticket fields: {ticket}")
            else:
                self.log_test("a) User creates ticket", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("a) User creates ticket", False, f"Exception: {e}")
            
        # b) User lists own tickets → should include new one, unreadForAdmin=1
        try:
            response = self.make_request("GET", "/support/tickets", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                tickets = data.get("tickets", [])
                if len(tickets) > 0:
                    found_ticket = None
                    for t in tickets:
                        if t.get("id") == self.test_ticket_id:
                            found_ticket = t
                            break
                    
                    if found_ticket and "messages" not in found_ticket and found_ticket.get("unreadForAdmin") == 1:
                        self.log_test("b) User lists own tickets", True, f"Found ticket with unreadForAdmin=1, no messages field")
                    else:
                        self.log_test("b) User lists own tickets", False, f"Ticket structure issue: {found_ticket}")
                else:
                    self.log_test("b) User lists own tickets", False, "No tickets found")
            else:
                self.log_test("b) User lists own tickets", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("b) User lists own tickets", False, f"Exception: {e}")
            
        # c) User calls /support/unread → 0 (initially no admin replies)
        try:
            response = self.make_request("GET", "/support/unread", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread == 0:
                    self.log_test("c) User unread count", True, f"Unread count: {unread}")
                else:
                    self.log_test("c) User unread count", False, f"Expected 0, got {unread}")
            else:
                self.log_test("c) User unread count", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("c) User unread count", False, f"Exception: {e}")
            
        # d) Admin calls /admin/support/tickets?status=open → sees ticket
        try:
            response = self.make_request("GET", "/admin/support/tickets", params={"status": "open"}, token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                tickets = data.get("tickets", [])
                found_ticket = any(t.get("id") == self.test_ticket_id for t in tickets)
                if found_ticket:
                    self.log_test("d) Admin lists open tickets", True, f"Admin sees {len(tickets)} open tickets including test ticket")
                else:
                    self.log_test("d) Admin lists open tickets", False, f"Test ticket not found in admin list")
            else:
                self.log_test("d) Admin lists open tickets", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("d) Admin lists open tickets", False, f"Exception: {e}")
            
        # e) Admin calls /admin/support/unread → ≥1
        try:
            response = self.make_request("GET", "/admin/support/unread", token=self.admin_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread >= 1:
                    self.log_test("e) Admin unread count", True, f"Admin unread count: {unread}")
                else:
                    self.log_test("e) Admin unread count", False, f"Expected >=1, got {unread}")
            else:
                self.log_test("e) Admin unread count", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("e) Admin unread count", False, f"Exception: {e}")
            
        # f) Admin views ticket by id → unreadForAdmin resets to 0
        if self.test_ticket_id:
            try:
                response = self.make_request("GET", f"/support/tickets/{self.test_ticket_id}", token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("unreadForAdmin") == 0:
                        self.log_test("f) Admin views ticket", True, "Admin view resets unreadForAdmin to 0")
                    else:
                        self.log_test("f) Admin views ticket", False, f"unreadForAdmin not reset: {ticket.get('unreadForAdmin')}")
                else:
                    self.log_test("f) Admin views ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("f) Admin views ticket", False, f"Exception: {e}")
                
        # g) Admin posts reply "We're looking into it"
        if self.test_ticket_id:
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
                        self.log_test("g) Admin posts reply", True, "Admin reply posted, unreadForUser incremented")
                    else:
                        self.log_test("g) Admin posts reply", False, f"Invalid reply structure: {ticket}")
                else:
                    self.log_test("g) Admin posts reply", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("g) Admin posts reply", False, f"Exception: {e}")
                
        # h) User calls /support/unread → ≥1
        try:
            response = self.make_request("GET", "/support/unread", token=self.master_token)
            if response.status_code == 200:
                data = response.json()
                unread = data.get("unread", -1)
                if unread >= 1:
                    self.log_test("h) User unread after admin reply", True, f"User unread count: {unread}")
                else:
                    self.log_test("h) User unread after admin reply", False, f"Expected >=1, got {unread}")
            else:
                self.log_test("h) User unread after admin reply", False, f"Status {response.status_code}: {response.text}")
        except Exception as e:
            self.log_test("h) User unread after admin reply", False, f"Exception: {e}")
            
        # i) User fetches ticket → unreadForUser resets to 0, messages has 2 entries (user + admin)
        if self.test_ticket_id:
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
                        self.log_test("i) User fetches ticket", True, "User view resets unreadForUser, 2 messages found")
                    else:
                        self.log_test("i) User fetches ticket", False, f"Invalid ticket state: {ticket}")
                else:
                    self.log_test("i) User fetches ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("i) User fetches ticket", False, f"Exception: {e}")
                
        # j) User posts follow-up "Thanks"
        if self.test_ticket_id:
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
                        self.log_test("j) User posts follow-up", True, "User followup posted, unreadForAdmin incremented")
                    else:
                        self.log_test("j) User posts follow-up", False, f"Invalid followup structure: {ticket}")
                else:
                    self.log_test("j) User posts follow-up", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("j) User posts follow-up", False, f"Exception: {e}")
                
        # k) Admin closes ticket via PATCH { status: 'closed' }
        if self.test_ticket_id:
            try:
                response = self.make_request("PATCH", f"/admin/support/tickets/{self.test_ticket_id}", 
                                           {"status": "closed"}, token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("status") == "closed":
                        self.log_test("k) Admin closes ticket", True, "Ticket closed successfully")
                    else:
                        self.log_test("k) Admin closes ticket", False, f"Ticket not closed: {ticket}")
                else:
                    self.log_test("k) Admin closes ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("k) Admin closes ticket", False, f"Exception: {e}")
                
        # l) User tries to post message → 400 (closed)
        if self.test_ticket_id:
            try:
                response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                           {"text": "Can't post this"}, token=self.master_token)
                if response.status_code == 400:
                    error_msg = response.json().get("error", "").lower()
                    if "closed" in error_msg:
                        self.log_test("l) User tries to post to closed ticket", True, "Correctly rejected post to closed ticket")
                    else:
                        self.log_test("l) User tries to post to closed ticket", False, f"Wrong error message: {error_msg}")
                else:
                    self.log_test("l) User tries to post to closed ticket", False, f"Expected 400, got {response.status_code}")
            except Exception as e:
                self.log_test("l) User tries to post to closed ticket", False, f"Exception: {e}")
                
        # m) Admin reopens via PATCH { status: 'open' } and confirms works again
        if self.test_ticket_id:
            try:
                response = self.make_request("PATCH", f"/admin/support/tickets/{self.test_ticket_id}", 
                                           {"status": "open"}, token=self.admin_token)
                if response.status_code == 200:
                    data = response.json()
                    ticket = data.get("ticket", {})
                    if ticket.get("status") == "open":
                        self.log_test("m) Admin reopens ticket", True, "Ticket reopened successfully")
                        
                        # Test that posting works again
                        response = self.make_request("POST", f"/support/tickets/{self.test_ticket_id}/messages", 
                                                   {"text": "Now I can post again"}, token=self.master_token)
                        if response.status_code == 200:
                            self.log_test("m) Post to reopened ticket works", True, "Can post to reopened ticket")
                        else:
                            self.log_test("m) Post to reopened ticket works", False, f"Can't post to reopened ticket: {response.status_code}")
                    else:
                        self.log_test("m) Admin reopens ticket", False, f"Ticket not reopened: {ticket}")
                else:
                    self.log_test("m) Admin reopens ticket", False, f"Status {response.status_code}: {response.text}")
            except Exception as e:
                self.log_test("m) Admin reopens ticket", False, f"Exception: {e}")
                
    def test_validation_rules(self):
        """Test validation rules"""
        print("\n=== Testing Validation Rules ===")
        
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
        if self.test_ticket_id:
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
            response = self.make_request("POST", "/support/tickets", {"subject": "test", "message": "test"})  # No token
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
            
        # Test user trying to access another user's ticket
        if self.test_ticket_id:
            # Create a new user first
            new_user_email = f"testuser_{int(time.time())}@example.com"
            try:
                response = self.make_request("POST", "/auth/signup", {
                    "email": new_user_email,
                    "password": "testpass123"
                })
                if response.status_code == 200:
                    new_user_token = response.json().get("token")
                    if new_user_token:
                        # Try to access master user's ticket
                        response = self.make_request("GET", f"/support/tickets/{self.test_ticket_id}", token=new_user_token)
                        if response.status_code == 403:
                            self.log_test("Validation - cross-user access", True, "Correctly rejected cross-user ticket access")
                        else:
                            self.log_test("Validation - cross-user access", False, f"Expected 403, got {response.status_code}")
                    else:
                        self.log_test("Validation - cross-user access", False, "Failed to get new user token")
                else:
                    self.log_test("Validation - cross-user access", False, f"Failed to create new user: {response.status_code}")
            except Exception as e:
                self.log_test("Validation - cross-user access", False, f"Exception: {e}")
                
    def run_all_tests(self):
        """Run all test suites"""
        print(f"Starting Support Ticket System Testing")
        print(f"Base URL: {BASE_URL}")
        print(f"API Base: {API_BASE}")
        
        start_time = time.time()
        
        # Setup authentication
        self.setup_auth()
        
        if not self.admin_token or not self.master_token:
            print("❌ Cannot proceed without authentication tokens")
            return False
            
        # Run test suites
        self.test_support_tickets()
        self.test_validation_rules()
        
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
    tester = SupportTicketTester()
    success = tester.run_all_tests()
    exit(0 if success else 1)