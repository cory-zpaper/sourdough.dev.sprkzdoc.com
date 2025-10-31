#!/bin/bash

# Sourdough API Test Script
# Tests all CRUD operations for all endpoints

# Don't exit on error, we want to run all tests
set +e

# Configuration
API_BASE_URL="${API_BASE_URL:-https://sourdough.dev.sprkzdoc.com}"
TEMP_PDF="/tmp/test-sample.pdf"

# Color codes for output
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Counters
TESTS_PASSED=0
TESTS_FAILED=0

# Function to print section headers
print_header() {
    echo -e "\n${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}\n"
}

# Function to print test step
print_step() {
    echo -e "${YELLOW}➜${NC} $1"
}

# Function to print success
print_success() {
    echo -e "${GREEN}✓${NC} $1"
    ((TESTS_PASSED++))
}

# Function to print failure
print_failure() {
    echo -e "${RED}✗${NC} $1"
    ((TESTS_FAILED++))
}

# Function to extract ID from JSON response
extract_id() {
    echo "$1" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4
}

# Create a test PDF file
create_test_pdf() {
    print_step "Creating test PDF file..."
    echo "%PDF-1.4
1 0 obj
<<
/Type /Catalog
/Pages 2 0 R
>>
endobj
2 0 obj
<<
/Type /Pages
/Kids [3 0 R]
/Count 1
>>
endobj
3 0 obj
<<
/Type /Page
/Parent 2 0 R
/Resources <<
/Font <<
/F1 <<
/Type /Font
/Subtype /Type1
/BaseFont /Helvetica
>>
>>
>>
/MediaBox [0 0 612 792]
/Contents 4 0 R
>>
endobj
4 0 obj
<<
/Length 44
>>
stream
BT
/F1 12 Tf
100 700 Td
(Test PDF) Tj
ET
endstream
endobj
xref
0 5
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000317 00000 n
trailer
<<
/Size 5
/Root 1 0 R
>>
startxref
410
%%EOF" > "$TEMP_PDF"
    print_success "Test PDF created at $TEMP_PDF"
}

# Clean up test PDF
cleanup_test_pdf() {
    if [ -f "$TEMP_PDF" ]; then
        rm "$TEMP_PDF"
        print_step "Cleaned up test PDF"
    fi
}

# Test Health Check
test_health_check() {
    print_header "Testing Health Check"

    print_step "GET /health"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/health")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Health check passed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    else
        print_failure "Health check failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test PDF Management
test_pdf_management() {
    print_header "Testing PDF Management"

    # Upload PDF
    print_step "POST /api/pdfs - Upload PDF"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/pdfs" \
        -F "file=@$TEMP_PDF")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        PDF_ID=$(extract_id "$BODY")
        print_success "PDF uploaded successfully (HTTP $HTTP_CODE)"
        echo "PDF ID: $PDF_ID"
    else
        print_failure "PDF upload failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List PDFs
    print_step "GET /api/pdfs - List all PDFs"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/pdfs")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed PDFs successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "PDF count: $COUNT"
    else
        print_failure "List PDFs failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific PDF
    print_step "GET /api/pdfs/$PDF_ID - Get PDF details"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/pdfs/$PDF_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved PDF details successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get PDF details failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete PDF
    print_step "DELETE /api/pdfs/$PDF_ID - Delete PDF"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/pdfs/$PDF_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "PDF deleted successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Delete PDF failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test Message Templates
test_message_templates() {
    print_header "Testing Message Templates"

    # Create Message Template
    print_step "POST /api/messages - Create message template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/messages" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "Test Message",
            "description": "Test message template",
            "channelType": "email",
            "messageText": "Hello, this is a test message",
            "subject": "Test Subject"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        MESSAGE_ID=$(extract_id "$BODY")
        print_success "Message template created (HTTP $HTTP_CODE)"
        echo "Message ID: $MESSAGE_ID"
    else
        print_failure "Create message template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List Message Templates
    print_step "GET /api/messages - List all message templates"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/messages")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed message templates successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Message template count: $COUNT"
    else
        print_failure "List message templates failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Message Template
    print_step "GET /api/messages/$MESSAGE_ID - Get message template"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/messages/$MESSAGE_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved message template successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get message template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Message Template (PATCH)
    print_step "PATCH /api/messages/$MESSAGE_ID - Update message template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/messages/$MESSAGE_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "messageText": "Updated test message"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Message template updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update message template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Message Template
    print_step "DELETE /api/messages/$MESSAGE_ID - Delete message template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/messages/$MESSAGE_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Message template deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete message template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test Channel Templates
test_channel_templates() {
    print_header "Testing Channel Templates"

    # First create a message template to reference
    print_step "Creating message template for channel reference..."
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/messages" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "Channel Test Message",
            "channelType": "sms",
            "messageText": "Test message for channel"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        REF_MESSAGE_ID=$(extract_id "$BODY")
        print_success "Reference message template created: $REF_MESSAGE_ID"
    else
        print_failure "Failed to create reference message template"
        return 1
    fi

    # Create Channel Template
    print_step "POST /api/channels - Create channel template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/channels" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"Test Channel\",
            \"description\": \"Test channel template\",
            \"type\": \"sms\",
            \"roleId\": \"test-role-123\",
            \"messageTemplateId\": \"$REF_MESSAGE_ID\"
        }")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        CHANNEL_ID=$(extract_id "$BODY")
        print_success "Channel template created (HTTP $HTTP_CODE)"
        echo "Channel ID: $CHANNEL_ID"
    else
        print_failure "Create channel template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        # Clean up reference message
        curl -s -X DELETE "$API_BASE_URL/api/messages/$REF_MESSAGE_ID" > /dev/null
        return 1
    fi

    # List Channel Templates
    print_step "GET /api/channels - List all channel templates"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/channels")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed channel templates successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Channel template count: $COUNT"
    else
        print_failure "List channel templates failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Channel Template
    print_step "GET /api/channels/$CHANNEL_ID - Get channel template"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/channels/$CHANNEL_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved channel template successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get channel template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Channel Template (PATCH)
    print_step "PATCH /api/channels/$CHANNEL_ID - Update channel template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/channels/$CHANNEL_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "description": "Updated channel template"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Channel template updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update channel template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Channel Template
    print_step "DELETE /api/channels/$CHANNEL_ID - Delete channel template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/channels/$CHANNEL_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Channel template deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete channel template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Clean up reference message template
    print_step "Cleaning up reference message template..."
    curl -s -X DELETE "$API_BASE_URL/api/messages/$REF_MESSAGE_ID" > /dev/null
    print_success "Reference message template cleaned up"
}

# Test Journey Templates
test_journey_templates() {
    print_header "Testing Journey Templates"

    # First create a message and channel template to reference
    print_step "Creating message template for journey reference..."
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/messages" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "Journey Test Message",
            "messageText": "Test message for journey"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)
    REF_MESSAGE_ID=$(extract_id "$BODY")

    print_step "Creating channel template for journey reference..."
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/channels" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"Journey Test Channel\",
            \"messageTemplateId\": \"$REF_MESSAGE_ID\"
        }")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)
    REF_CHANNEL_ID=$(extract_id "$BODY")
    print_success "Reference templates created"

    # Create Journey Template
    print_step "POST /api/journeys - Create journey template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/journeys" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"Test Journey\",
            \"description\": \"Test journey template\",
            \"channels\": [
                {
                    \"roleId\": \"doctor\",
                    \"channelTemplateId\": \"$REF_CHANNEL_ID\"
                }
            ]
        }")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        JOURNEY_ID=$(extract_id "$BODY")
        print_success "Journey template created (HTTP $HTTP_CODE)"
        echo "Journey ID: $JOURNEY_ID"
    else
        print_failure "Create journey template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        # Clean up references
        curl -s -X DELETE "$API_BASE_URL/api/channels/$REF_CHANNEL_ID" > /dev/null
        curl -s -X DELETE "$API_BASE_URL/api/messages/$REF_MESSAGE_ID" > /dev/null
        return 1
    fi

    # List Journey Templates
    print_step "GET /api/journeys - List all journey templates"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/journeys")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed journey templates successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Journey template count: $COUNT"
    else
        print_failure "List journey templates failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Journey Template
    print_step "GET /api/journeys/$JOURNEY_ID - Get journey template"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/journeys/$JOURNEY_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved journey template successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get journey template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Journey Template (PATCH)
    print_step "PATCH /api/journeys/$JOURNEY_ID - Update journey template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/journeys/$JOURNEY_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "description": "Updated journey template"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Journey template updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update journey template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Journey Template
    print_step "DELETE /api/journeys/$JOURNEY_ID - Delete journey template"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/journeys/$JOURNEY_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Journey template deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete journey template failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Clean up reference templates
    print_step "Cleaning up reference templates..."
    curl -s -X DELETE "$API_BASE_URL/api/channels/$REF_CHANNEL_ID" > /dev/null
    curl -s -X DELETE "$API_BASE_URL/api/messages/$REF_MESSAGE_ID" > /dev/null
    print_success "Reference templates cleaned up"
}

# Test Viewer Configs
test_viewer_configs() {
    print_header "Testing Viewer Configs"

    # Create Viewer Config
    print_step "POST /api/viewer-configs - Create viewer config"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/viewer-configs" \
        -H "Content-Type: application/json" \
        -d '{
            "configName": "Test Viewer Config",
            "configDescription": "Test viewer configuration",
            "viewerSettings": {
                "showThumbnails": true,
                "showToolbar": true,
                "zoomPercent": "100",
                "theme": {
                    "primaryColor": "#667eea",
                    "secondaryColor": "#764ba2"
                }
            }
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        VIEWER_ID=$(extract_id "$BODY")
        print_success "Viewer config created (HTTP $HTTP_CODE)"
        echo "Viewer Config ID: $VIEWER_ID"
    else
        print_failure "Create viewer config failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List Viewer Configs
    print_step "GET /api/viewer-configs - List all viewer configs"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/viewer-configs")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed viewer configs successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Viewer config count: $COUNT"
    else
        print_failure "List viewer configs failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Viewer Config
    print_step "GET /api/viewer-configs/$VIEWER_ID - Get viewer config"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/viewer-configs/$VIEWER_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved viewer config successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get viewer config failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Viewer Config (PATCH)
    print_step "PATCH /api/viewer-configs/$VIEWER_ID - Update viewer config"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/viewer-configs/$VIEWER_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "viewerSettings": {
                "zoomPercent": "150"
            }
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Viewer config updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update viewer config failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Viewer Config
    print_step "DELETE /api/viewer-configs/$VIEWER_ID - Delete viewer config"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/viewer-configs/$VIEWER_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Viewer config deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete viewer config failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test Journey Instances
test_journey_instances() {
    print_header "Testing Journey Instances"

    # Create Journey Instance
    print_step "POST /api/journey-instances - Create journey instance"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/journey-instances" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "Test Journey Instance",
            "description": "Test journey instance for API testing",
            "channels": [
                {
                    "roleId": "test-role",
                    "channelTemplateId": "test-channel-123"
                }
            ]
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        JOURNEY_ID=$(extract_id "$BODY")
        print_success "Journey instance created (HTTP $HTTP_CODE)"
        echo "Journey ID: $JOURNEY_ID"
    else
        print_failure "Create journey instance failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List Journey Instances
    print_step "GET /api/journey-instances - List all journey instances"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/journey-instances")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed journey instances successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Journey instance count: $COUNT"
    else
        print_failure "List journey instances failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Journey Instance
    print_step "GET /api/journey-instances/$JOURNEY_ID - Get journey instance"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/journey-instances/$JOURNEY_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved journey instance successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get journey instance failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Journey Instance (PATCH)
    print_step "PATCH /api/journey-instances/$JOURNEY_ID - Update journey instance"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/journey-instances/$JOURNEY_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "description": "Updated journey instance description"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Journey instance updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update journey instance failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Journey Instance
    print_step "DELETE /api/journey-instances/$JOURNEY_ID - Delete journey instance"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/journey-instances/$JOURNEY_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Journey instance deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete journey instance failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test WebHooks
test_webhooks() {
    print_header "Testing WebHooks"

    # Create WebHook
    print_step "POST /api/webhooks - Create webhook"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/webhooks" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "Test Webhook",
            "description": "Test webhook for API testing",
            "url": "https://example.com/webhook/test",
            "method": "POST",
            "timeout": 30000,
            "authentication": {
                "type": "bearer",
                "token": "test-token-12345"
            },
            "defaultPayload": {
                "includeJourneyData": true,
                "includeFormData": true,
                "customFields": {
                    "source": "test",
                    "environment": "testing"
                },
                "attachments": {
                    "includeCurrentPDF": true,
                    "includeAuditDocument": false
                }
            }
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        WEBHOOK_ID=$(extract_id "$BODY")
        print_success "Webhook created (HTTP $HTTP_CODE)"
        echo "Webhook ID: $WEBHOOK_ID"
    else
        print_failure "Create webhook failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List WebHooks
    print_step "GET /api/webhooks - List all webhooks"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/webhooks")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed webhooks successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Webhook count: $COUNT"
    else
        print_failure "List webhooks failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific WebHook
    print_step "GET /api/webhooks/$WEBHOOK_ID - Get webhook"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/webhooks/$WEBHOOK_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved webhook successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get webhook failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update WebHook (PATCH)
    print_step "PATCH /api/webhooks/$WEBHOOK_ID - Update webhook"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/webhooks/$WEBHOOK_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "description": "Updated webhook description",
            "timeout": 60000
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Webhook updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update webhook failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete WebHook
    print_step "DELETE /api/webhooks/$WEBHOOK_ID - Delete webhook"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/webhooks/$WEBHOOK_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Webhook deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete webhook failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Test Organizations
test_organizations() {
    print_header "Testing Organizations"

    # Create Organization
    print_step "POST /api/organizations - Create organization"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_BASE_URL/api/organizations" \
        -H "Content-Type: application/json" \
        -d '{
            "api_key": "abc123xyz",
            "name": "Acme Inc.",
            "phone": "8005551234"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        ORG_ID=$(extract_id "$BODY")
        print_success "Organization created (HTTP $HTTP_CODE)"
        echo "Organization ID: $ORG_ID"
    else
        print_failure "Create organization failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        return 1
    fi

    # List Organizations
    print_step "GET /api/organizations - List all organizations"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/organizations")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Listed organizations successfully (HTTP $HTTP_CODE)"
        COUNT=$(echo "$BODY" | grep -o '"count":[0-9]*' | cut -d':' -f2)
        echo "Organization count: $COUNT"
    else
        print_failure "List organizations failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Get specific Organization
    print_step "GET /api/organizations/$ORG_ID - Get organization"
    RESPONSE=$(curl -s -w "\n%{http_code}" "$API_BASE_URL/api/organizations/$ORG_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Retrieved organization successfully (HTTP $HTTP_CODE)"
    else
        print_failure "Get organization failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Update Organization (PATCH)
    print_step "PATCH /api/organizations/$ORG_ID - Update organization"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PATCH "$API_BASE_URL/api/organizations/$ORG_ID" \
        -H "Content-Type: application/json" \
        -d '{
            "phone": "8005559999"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Organization updated (HTTP $HTTP_CODE)"
    else
        print_failure "Update organization failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi

    # Delete Organization
    print_step "DELETE /api/organizations/$ORG_ID - Delete organization"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_BASE_URL/api/organizations/$ORG_ID")
    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Organization deleted (HTTP $HTTP_CODE)"
    else
        print_failure "Delete organization failed (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
    fi
}

# Main execution
main() {
    echo -e "${BLUE}╔════════════════════════════════════════╗${NC}"
    echo -e "${BLUE}║  Sourdough API Comprehensive Tests    ║${NC}"
    echo -e "${BLUE}╚════════════════════════════════════════╝${NC}"
    echo -e "API Base URL: ${GREEN}$API_BASE_URL${NC}\n"

    # Create test PDF
    create_test_pdf

    # Run all tests
    test_health_check
    test_pdf_management
    test_message_templates
    test_channel_templates
    test_journey_templates
    test_viewer_configs
    test_journey_instances
    test_webhooks
    test_organizations

    # Clean up
    cleanup_test_pdf

    # Print summary
    print_header "Test Summary"
    echo -e "Tests Passed: ${GREEN}$TESTS_PASSED${NC}"
    echo -e "Tests Failed: ${RED}$TESTS_FAILED${NC}"

    TOTAL=$((TESTS_PASSED + TESTS_FAILED))
    echo -e "Total Tests: $TOTAL"

    if [ $TESTS_FAILED -eq 0 ]; then
        echo -e "\n${GREEN}All tests passed! 🎉${NC}\n"
        exit 0
    else
        echo -e "\n${RED}Some tests failed. Please review the output above.${NC}\n"
        exit 1
    fi
}

# Run main function
main
