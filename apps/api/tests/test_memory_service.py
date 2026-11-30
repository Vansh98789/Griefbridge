from app.services.memory_service import cosine_similarity, rank_by_similarity


def test_cosine_similarity_basics():
    assert abs(cosine_similarity([1, 0], [1, 0]) - 1) < 1e-9
    assert cosine_similarity([1, 0], [0, 1]) == 0
    assert cosine_similarity([1, 0], [1, 0, 0]) == 0  # different sizes
    assert cosine_similarity([0, 0], [1, 1]) == 0  # zero vector
    assert cosine_similarity([], [1]) == 0


def test_rank_puts_most_similar_first_and_skips_unusable_items():
    items = [("fishing", [1.0, 0.0]), ("cooking", [0.0, 1.0]), ("old-size", [1.0]), ("none", None)]
    assert rank_by_similarity([0.9, 0.1], items, 2) == ["fishing", "cooking"]


def test_rank_falls_back_to_given_order_when_nothing_is_comparable():
    items = [("a", None), ("b", [1.0])]
    assert rank_by_similarity([1.0, 0.0], items, 5) == ["a", "b"]
    assert rank_by_similarity([1.0, 0.0], items, 1) == ["a"]
