import math
import numpy as np
from typing import List, Dict, Set, Tuple, Any
from collections import Counter


def calculate_extraction_metrics(
    predicted_skills: List[str], ground_truth_skills: List[str]
) -> Dict[str, float]:
    """
    Computes token-level Precision, Recall, and F1-Score for skill extraction.
    """
    pred_set = set(s.lower().strip() for s in predicted_skills)
    truth_set = set(s.lower().strip() for s in ground_truth_skills)

    if not pred_set and not truth_set:
        return {"precision": 1.0, "recall": 1.0, "f1": 1.0}

    true_positives = len(pred_set.intersection(truth_set))
    precision = true_positives / len(pred_set) if pred_set else 0.0
    recall = true_positives / len(truth_set) if truth_set else 0.0
    f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }


def calculate_normalization_accuracy(
    predicted_ids: List[str], ground_truth_ids: List[str]
) -> float:
    """Computes exact-match accuracy for canonical skill normalization."""
    if not predicted_ids or not ground_truth_ids:
        return 0.0
    matches = sum(1 for p, g in zip(predicted_ids, ground_truth_ids) if p == g)
    return round(matches / len(ground_truth_ids), 4)


def calculate_retrieval_metrics(
    retrieved_ids: List[str], relevant_ids: List[str], k: int = 5
) -> Dict[str, float]:
    """
    Computes Precision@K and Recall@K for semantic skill retrieval.
    """
    top_k = retrieved_ids[:k]
    rel_set = set(relevant_ids)

    hits = len(set(top_k).intersection(rel_set))
    precision_at_k = hits / len(top_k) if top_k else 0.0
    recall_at_k = hits / len(rel_set) if rel_set else 0.0

    return {
        f"precision@{k}": round(precision_at_k, 4),
        f"recall@{k}": round(recall_at_k, 4),
    }


def calculate_classification_metrics(
    y_true: List[str], y_pred: List[str]
) -> Dict[str, Any]:
    """
    Computes Macro F1 and Confusion Matrix for multi-class competency classification.
    Classes: DEMONSTRATED, DEVELOPING, NEEDS_ASSESSMENT, JOB_REQUIREMENT_GAP.
    """
    classes = sorted(list(set(y_true).union(set(y_pred))))
    class_index = {c: i for i, c in enumerate(classes)}
    matrix = [[0] * len(classes) for _ in range(len(classes))]

    for t, p in zip(y_true, y_pred):
        if t in class_index and p in class_index:
            matrix[class_index[t]][class_index[p]] += 1

    # Macro F1
    f1_scores = []
    for c in classes:
        idx = class_index[c]
        tp = matrix[idx][idx]
        fp = sum(matrix[r][idx] for r in range(len(classes))) - tp
        fn = sum(matrix[idx][c_idx] for c_idx in range(len(classes))) - tp

        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        f1_scores.append(f1)

    macro_f1 = sum(f1_scores) / len(f1_scores) if f1_scores else 0.0

    return {
        "macro_f1": round(macro_f1, 4),
        "classes": classes,
        "confusion_matrix": matrix,
    }


def calculate_ndcg_at_k(recommended_ids: List[str], ideal_ids: List[str], k: int = 5) -> float:
    """Computes Normalized Discounted Cumulative Gain at K for recommendations."""
    top_recs = recommended_ids[:k]
    dcg = 0.0
    for i, item in enumerate(top_recs):
        if item in ideal_ids:
            relevance = 1.0
            dcg += relevance / math.log2(i + 2)  # i+2 because log2(1) is 0

    idcg = sum(1.0 / math.log2(i + 2) for i in range(min(len(ideal_ids), k)))
    if idcg == 0.0:
        return 1.0 if not top_recs else 0.0
    return round(dcg / idcg, 4)


def calculate_calibration_error(
    confidences: List[float], accuracies: List[int], num_bins: int = 5
) -> float:
    """
    Computes Expected Calibration Error (ECE) across confidence bins.
    """
    if not confidences or len(confidences) != len(accuracies):
        return 0.0

    bin_boundaries = np.linspace(0.0, 1.0, num_bins + 1)
    ece = 0.0
    n = len(confidences)

    for i in range(num_bins):
        low, high = bin_boundaries[i], bin_boundaries[i + 1]
        in_bin = [
            (c, a) for c, a in zip(confidences, accuracies)
            if (low <= c <= high if i == num_bins - 1 else low <= c < high)
        ]
        if not in_bin:
            continue

        bin_conf = sum(c for c, _ in in_bin) / len(in_bin)
        bin_acc = sum(a for _, a in in_bin) / len(in_bin)
        weight = len(in_bin) / n
        ece += weight * abs(bin_acc - bin_conf)

    return round(float(ece), 4)
