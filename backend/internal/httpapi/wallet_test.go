package httpapi

import (
	"strings"
	"testing"
)

func TestShopPurchases(t *testing.T) {
	if shopPurchases["superLike1"].Cost != 15 ||
		shopPurchases["superLike1"].Quantity != 1 ||
		shopPurchases["superLike1"].ColumnName != "extra_super_likes" {
		t.Fatal("superLike1 catalogue is incorrect")
	}
	if shopPurchases["undo5"].Cost != 20 ||
		shopPurchases["undo5"].Quantity != 5 ||
		shopPurchases["undo5"].ColumnName != "extra_undos" {
		t.Fatal("undo5 catalogue is incorrect")
	}
}

func TestExchangePurchases(t *testing.T) {
	if exchangePurchases["bamboo220"].Cost != 40 ||
		exchangePurchases["bamboo220"].Quantity != 220 ||
		exchangePurchases["bamboo220"].ColumnName != "bamboo" {
		t.Fatal("bamboo220 catalogue is incorrect")
	}
	if exchangePurchases["lantern"].Cost != 30 ||
		exchangePurchases["lantern"].ColumnName != "lanterns" {
		t.Fatal("lantern catalogue is incorrect")
	}
}

func TestValidClientID(t *testing.T) {
	if validClientID("") || validClientID(strings.Repeat("a", 101)) || !validClientID("1734-abc") {
		t.Fatal("clientId must be 1 to 100 characters")
	}
}
