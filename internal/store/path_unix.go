//go:build !windows

package store

func samePath(a, b string) bool {
	return a == b
}
